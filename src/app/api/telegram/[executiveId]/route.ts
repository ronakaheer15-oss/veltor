import { NextRequest, NextResponse } from "next/server";
import { orchestrateBoardCommand } from "@/lib/gemini";
import { sendTelegramMessage } from "@/lib/telegram";
import {
  addMessages,
  addProposals,
  readBoardState,
  updateExecutive,
} from "@/lib/store";
import type { ApprovalProposal, BoardMessage } from "@/lib/types";

interface TelegramUpdate {
  message?: {
    message_id: number;
    chat?: { id: number | string };
    text?: string;
    from?: { first_name?: string; username?: string };
  };
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ executiveId: string }> }
) {
  try {
    const { executiveId } = await context.params;
    const update = (await req.json()) as TelegramUpdate;
    const incomingText = update.message?.text?.trim();
    const chatId = update.message?.chat?.id ? String(update.message.chat.id) : "";

    if (!incomingText || !chatId) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const state = await readBoardState();
    const executive = state.executives.find(
      (e) => e.id.toLowerCase() === executiveId.toLowerCase()
    );

    if (!executive) {
      return NextResponse.json({ error: "Executive not found" }, { status: 404 });
    }

    // Auto-capture the founder's Telegram chat ID on first message if not configured yet
    if (!executive.telegramChatId) {
      await updateExecutive(executive.id, { telegramChatId: chatId });
    }

    const channel = executive.id;
    const founderMsg: BoardMessage = {
      id: `msg_${Date.now()}_tg_founder`,
      channel,
      senderType: "founder",
      content: `[Telegram] ${incomingText}`,
      timestamp: new Date().toISOString(),
    };

    const stateWithFounder = await addMessages([founderMsg]);

    const orchestration = await orchestrateBoardCommand({
      message: incomingText,
      state: stateWithFounder,
      targetExecutiveId: executive.id,
      channel,
    });

    const nowBase = Date.now();
    const createdProposals: ApprovalProposal[] = orchestration.proposals.map((p, idx) => {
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

    const createdMessages: BoardMessage[] = orchestration.responses.map((r, idx) => {
      const exec = stateWithFounder.executives.find((e) => e.id === r.executiveId);
      const linkedProposalIds = createdProposals
        .filter((p) => p.executiveId === r.executiveId)
        .map((p) => p.id);

      return {
        id: `msg_${nowBase}_${idx}_tg_exec`,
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
    }
    await addMessages(createdMessages);

    if (executive.telegramBotToken) {
      const replyLines = createdMessages.map(
        (m) => `${m.executiveRole ?? executive.role}: ${m.content}`
      );
      if (createdProposals.length > 0) {
        replyLines.push(
          "",
          `Queued ${createdProposals.length} proposal(s) in your Boardroom Decision Queue for final approval:`
        );
        for (const p of createdProposals) {
          replyLines.push(`- [${p.platform.toUpperCase()}] ${p.title}`);
        }
      }
      await sendTelegramMessage(
        executive.telegramBotToken,
        chatId,
        replyLines.join("\n") || "Directive received."
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Telegram webhook error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
