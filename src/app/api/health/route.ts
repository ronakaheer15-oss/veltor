import { NextResponse } from "next/server";
import { getStorageBackendName } from "@/lib/store";
import { syncTelegramPollers } from "@/lib/telegramPoller";

export const dynamic = "force-dynamic";

export async function GET() {
  void syncTelegramPollers();
  return NextResponse.json({
    ok: true,
    storage: getStorageBackendName(),
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
}
