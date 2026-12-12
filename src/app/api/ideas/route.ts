import { NextRequest, NextResponse } from "next/server";
import { runIdeationAndSimulation } from "@/lib/ideation";
import {
  addIdeas,
  appendAuditLog,
  deleteIdea,
  readBoardState,
} from "@/lib/store";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      mode?: "validate" | "generate";
      seedIdea?: string;
      focusArea?: string;
    };

    const mode = body.mode === "generate" ? "generate" : "validate";
    if (mode === "validate" && !body.seedIdea?.trim()) {
      return NextResponse.json(
        { error: "seedIdea is required when validating an idea" },
        { status: 400 }
      );
    }

    const state = await readBoardState();
    const ideas = await runIdeationAndSimulation({
      mode,
      seedIdea: body.seedIdea?.trim(),
      focusArea: body.focusArea?.trim(),
      state,
    });

    await addIdeas(ideas);
    const updatedState = await appendAuditLog({
      id: `audit_${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: state.settings.founderName,
      action: mode === "validate" ? "IDEA_SIMULATE" : "IDEA_GENERATE",
      target: body.seedIdea?.trim().slice(0, 60) || body.focusArea?.trim() || "Verified Ideas",
      status: "success",
      details: `Generated ${ideas.length} web-verified simulation(s).`,
    });

    return NextResponse.json({ ideas, state: updatedState });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to run ideation simulation";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }
    const state = await deleteIdea(id);
    return NextResponse.json({ state });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to delete idea";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
