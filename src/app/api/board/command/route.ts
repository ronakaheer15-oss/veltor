import { NextRequest, NextResponse } from "next/server";
import { orchestrateBoardCommand } from "@/lib/gemini";
import { autoGenerateMediaForProposals } from "@/lib/geminiMedia";
import { persistOrchestrationMemory } from "@/lib/scheduler";
import { addMessages, addProposals, appendAuditLog, readBoardState } from "@/lib/store";
import { notifyProposalOnTelegram } from "@/lib/telegram";
import type { ApprovalProposal, BoardAttachment, BoardMessage } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      message?: string;
      targetExecutiveId?: string;
      channel?: string;
      attachments?: BoardAttachment[];
    };

    const attachments = Array.isArray(body.attachments) ? body.attachments : [];
    const rawMessage =
      body.message?.trim() ||
      (attachments.length > 0
        ? "Analyze the attached sample image(s) and execute the appropriate executive workflow."
        : "");
    if (!rawMessage) {
      return NextResponse.json({ error: "message or attachment is required" }, { status: 400 });
    }

    const channel = body.channel?.trim() || (body.targetExecutiveId ? body.targetExecutiveId : "boardroom");
    const initialState = await readBoardState();

    const founderMsg: BoardMessage = {
      id: `msg_${Date.now()}_founder`,
      channel,
      senderType: "founder",
      content: rawMessage,
      attachments: attachments.length > 0 ? attachments : undefined,
      timestamp: new Date().toISOString(),
    };

    const stateWithFounder = await addMessages([founderMsg]);

    const orchestration = await orchestrateBoardCommand({
      message: rawMessage,
      state: stateWithFounder,
      targetExecutiveId: body.targetExecutiveId,
      channel,
      attachments,
    });

    const nowBase = Date.now();
    const rawProposals: ApprovalProposal[] = orchestration.proposals.map((p, idx) => {
      const exec = stateWithFounder.executives.find((e) => e.id === p.executiveId);
      return {
        id: `prop_${nowBase}_${idx}`,
        executiveId: p.executiveId,
        executiveRole: exec?.role ?? p.executiveId.toUpperCase(),
        executiveName: exec?.name ?? "Executive",
        platform: p.platform,
        actionName: p.actionName,
        title: p.title,
        summary: p.summary,
        payload: p.payload,
        reasoning: p.reasoning,
        status: "pending",
        createdAt: new Date(nowBase + idx).toISOString(),
      };
    });

    const createdProposals = await autoGenerateMediaForProposals(rawProposals);

    const createdMessages: BoardMessage[] = orchestration.responses.map((r, idx) => {
      const exec = stateWithFounder.executives.find((e) => e.id === r.executiveId);
      const linkedProposalIds = createdProposals
        .filter((p) => p.executiveId === r.executiveId)
        .map((p) => p.id);

      return {
        id: `msg_${nowBase}_${idx}_exec`,
        channel,
        senderType: "executive",
        executiveId: r.executiveId,
        executiveRole: exec?.role ?? r.executiveId.toUpperCase(),
        executiveName: exec?.name ?? "Executive",
        content: r.content,
        proposalIds: linkedProposalIds.length > 0 ? linkedProposalIds : undefined,
        timestamp: new Date(nowBase + idx + 1).toISOString(),
      };
    });

    if (createdProposals.length > 0) {
      await addProposals(createdProposals);
      for (const proposal of createdProposals) {
        const exec = stateWithFounder.executives.find(
          (e) => e.id === proposal.executiveId
        );
        if (exec) {
          await notifyProposalOnTelegram(exec, proposal);
        }
      }
    }
    await addMessages(createdMessages);
    await persistOrchestrationMemory(orchestration.memoryUpdates);
    const finalState = await appendAuditLog({
      id: `audit_${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: initialState.settings.founderName,
      action: "BOARD_COMMAND",
      target: body.targetExecutiveId ? body.targetExecutiveId.toUpperCase() : "Auto-Route",
      status: "info",
      details: `${createdMessages.length} response(s), ${createdProposals.length} proposal(s) queued.`,
    });

    return NextResponse.json({
      mode: orchestration.mode,
      messages: [founderMsg, ...createdMessages],
      proposals: createdProposals,
      state: finalState,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to process board command";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
