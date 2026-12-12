import { NextRequest, NextResponse } from "next/server";
import { readBoardState } from "@/lib/store";
import { triggerBlandBriefingCall } from "@/lib/voiceCall";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      executiveId?: string;
      force?: boolean;
      customBriefing?: string;
    };

    const state = await readBoardState();
    const result = await triggerBlandBriefingCall({
      state,
      executiveId: body.executiveId,
      force: Boolean(body.force),
      customBriefing: body.customBriefing,
    });

    if (!result.called && result.skippedReason !== "calendar_busy") {
      return NextResponse.json({ error: result.message, result }, { status: 400 });
    }

    return NextResponse.json({ result, state: await readBoardState() });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to initiate voice call";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
