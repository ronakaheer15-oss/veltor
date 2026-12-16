import { NextRequest, NextResponse } from "next/server";
import { readBoardState } from "@/lib/store";
import {
  handleTelegramUpdate,
  type TelegramUpdatePayload,
} from "@/lib/telegramPoller";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ executiveId: string }> }
) {
  try {
    const { executiveId } = await context.params;
    const update = (await req.json()) as TelegramUpdatePayload;

    const state = await readBoardState();
    const executive = state.executives.find(
      (e) => e.id.toLowerCase() === executiveId.toLowerCase()
    );

    if (!executive || !executive.telegramBotToken?.trim()) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    await handleTelegramUpdate(
      executive.id,
      update,
      executive.telegramBotToken.trim(),
      executive.telegramBotUsername
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Telegram webhook error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
