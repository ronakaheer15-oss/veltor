import { NextResponse } from "next/server";
import { syncAllFromComposio } from "@/lib/composio";
import { mutateBoardState, readBoardState } from "@/lib/store";
import { syncTelegramPollers } from "@/lib/telegramPoller";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    let state = await readBoardState();
    void syncTelegramPollers();

    if (state.settings.hasComposioKey) {
      try {
        const synced = await syncAllFromComposio(state.connections);
        state = await mutateBoardState((curr) => ({
          ...curr,
          connections: synced,
        }));
      } catch {
        // Keep current connection state if Composio API key is invalid or unreachable
      }
    }

    return NextResponse.json(state);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load board state";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
