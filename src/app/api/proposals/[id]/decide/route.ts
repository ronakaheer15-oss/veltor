import { NextRequest, NextResponse } from "next/server";
import { executeProposalAction } from "@/lib/composio";
import { addMessage, appendAuditLog, readBoardState, updateProposal } from "@/lib/store";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as {
      decision?: "approve" | "reject";
      editedPayload?: Record<string, unknown>;
    };

    if (body.decision !== "approve" && body.decision !== "reject") {
      return NextResponse.json(
        { error: "decision must be 'approve' or 'reject'" },
        { status: 400 }
      );
    }

    const currentState = await readBoardState();
    const existing = currentState.proposals.find((p) => p.id === id);
    if (!existing) {
      return NextResponse.json({ error: "Proposal not found" }, { status: 404 });
    }

    if (existing.status !== "pending") {
      return NextResponse.json(
        { error: `Proposal already decided (${existing.status})` },
        { status: 409 }
      );
    }

    const decidedAt = new Date().toISOString();

    if (body.decision === "reject") {
      const { state, proposal } = await updateProposal(id, {
        status: "rejected",
        decidedAt,
        executionResult: "Rejected by founder.",
      });

      return NextResponse.json({ proposal, state });
    }

    const finalPayload =
      body.editedPayload && typeof body.editedPayload === "object"
        ? body.editedPayload
        : existing.payload;

    const proposalToRun = {
      ...existing,
      payload: finalPayload,
    };

    const execResult = await executeProposalAction(
      proposalToRun,
      currentState.connections,
      { baseUrl: req.nextUrl.origin }
    );

    const { proposal, state: afterProposalState } = await updateProposal(id, {
      payload: finalPayload,
      status: execResult.success ? "executed" : "failed",
      decidedAt,
      executionResult: execResult.output,
    });

    const finalState = await addMessage({
      id: `msg_${Date.now()}_sys`,
      channel: "boardroom",
      senderType: "system",
      content: `${execResult.success ? "Executed" : "Failed"} "${existing.title}" (${existing.executiveRole}): ${execResult.output}`,
      proposalIds: [id],
      timestamp: new Date().toISOString(),
    });

    const auditedState = await appendAuditLog({
      id: `audit_${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: currentState.settings.founderName,
      action: execResult.success ? "APPROVE_EXECUTE" : "APPROVE_FAILED",
      target: `${existing.platform.toUpperCase()} · ${existing.title}`,
      status: execResult.success ? "success" : "error",
      details: execResult.output,
    });

    return NextResponse.json({
      proposal,
      execution: execResult,
      state: auditedState ?? finalState ?? afterProposalState,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to decide proposal";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
