import { NextRequest, NextResponse } from "next/server";
import { updateExecutive } from "@/lib/store";
import { syncTelegramPollers } from "@/lib/telegramPoller";
import type { PlatformId } from "@/lib/types";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as {
      allowedPlatforms?: PlatformId[];
      systemPrompt?: string;
      title?: string;
      description?: string;
      name?: string;
      telegramBotToken?: string;
      telegramBotUsername?: string;
      telegramChatId?: string;
    };

    const patch: Partial<{
      allowedPlatforms: PlatformId[];
      systemPrompt: string;
      title: string;
      description: string;
      name: string;
      telegramBotToken: string;
      telegramBotUsername: string;
      telegramChatId: string;
    }> = {};

    if (Array.isArray(body.allowedPlatforms)) {
      patch.allowedPlatforms = body.allowedPlatforms;
    }
    if (typeof body.systemPrompt === "string") {
      patch.systemPrompt = body.systemPrompt.trim();
    }
    if (typeof body.title === "string") {
      patch.title = body.title.trim();
    }
    if (typeof body.description === "string") {
      patch.description = body.description.trim();
    }
    if (typeof body.name === "string") {
      patch.name = body.name.trim();
    }
    if (typeof body.telegramBotToken === "string") {
      patch.telegramBotToken = body.telegramBotToken.trim();
    }
    if (typeof body.telegramBotUsername === "string") {
      patch.telegramBotUsername = body.telegramBotUsername.trim();
    }
    if (typeof body.telegramChatId === "string") {
      patch.telegramChatId = body.telegramChatId.trim();
    }

    const { executive, state } = await updateExecutive(id, patch);
    if (!executive) {
      return NextResponse.json({ error: "Executive not found" }, { status: 404 });
    }

    if (typeof patch.telegramBotToken === "string") {
      void syncTelegramPollers();
    }

    return NextResponse.json({ executive, state });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update executive";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
