import { NextRequest, NextResponse } from "next/server";
import {
  initiatePlatformConnection,
  syncAllFromComposio,
  syncPlatformConnection,
} from "@/lib/composio";
import { mutateBoardState, readBoardState, updateConnection } from "@/lib/store";
import type { PlatformId } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      platformId?: PlatformId;
      action?: "connect" | "disconnect" | "sync" | "sync_all";
    };

    if (!body.action) {
      return NextResponse.json(
        { error: "action ('connect' | 'disconnect' | 'sync' | 'sync_all') is required" },
        { status: 400 }
      );
    }

    const currentState = await readBoardState();

    if (body.action === "sync_all") {
      const synced = await syncAllFromComposio(currentState.connections);
      const state = await mutateBoardState((curr) => ({
        ...curr,
        connections: synced,
      }));
      return NextResponse.json({
        state,
        message: "Synced connected apps from Composio.",
      });
    }

    if (!body.platformId) {
      return NextResponse.json(
        { error: "platformId is required for this action" },
        { status: 400 }
      );
    }
    const target = currentState.connections.find((c) => c.id === body.platformId);
    if (!target) {
      return NextResponse.json(
        { error: `Unknown platformId: ${body.platformId}` },
        { status: 404 }
      );
    }

    if (body.action === "disconnect") {
      const { connection, state } = await updateConnection(target.id, {
        connected: false,
        connectedAccountId: undefined,
      });
      return NextResponse.json({
        connection,
        state,
        message: `Disconnected ${target.name}.`,
      });
    }

    if (body.action === "sync") {
      const syncRes = await syncPlatformConnection(target.id, target.composioAppName);
      const { connection, state } = await updateConnection(target.id, {
        connected: syncRes.connected,
        connectedAccountId: syncRes.connectedAccountId ?? target.connectedAccountId,
        lastSyncedAt: new Date().toISOString(),
      });
      return NextResponse.json({
        connection,
        state,
        mode: syncRes.mode,
        message: syncRes.message,
      });
    }

    if (body.action === "connect") {
      const origin = req.nextUrl.origin;
      const connectRes = await initiatePlatformConnection(
        target.id,
        target.composioAppName,
        origin
      );
      const { connection, state } = await updateConnection(target.id, {
        connected: connectRes.connected,
        connectedAccountId: connectRes.connectedAccountId,
        lastSyncedAt: new Date().toISOString(),
      });
      return NextResponse.json({
        connection,
        state,
        mode: connectRes.mode,
        redirectUrl: connectRes.redirectUrl,
        message: connectRes.message,
      });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update connection";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
