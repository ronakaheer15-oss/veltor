import type { ApprovalProposal, Executive } from "./types";

const TELEGRAM_API_BASE = "https://api.telegram.org";

export interface TelegramSendResult {
  ok: boolean;
  description?: string;
}

export interface TelegramInlineButton {
  text: string;
  callback_data: string;
}

export interface TelegramReplyMarkup {
  inline_keyboard: TelegramInlineButton[][];
}

export async function sendTelegramMessage(
  botToken: string,
  chatId: string,
  text: string,
  replyToMessageId?: number,
  replyMarkup?: TelegramReplyMarkup
): Promise<TelegramSendResult> {
  const token = botToken.trim();
  const targetChat = chatId.trim();
  if (!token || !targetChat) {
    return { ok: false, description: "Missing bot token or chat ID" };
  }

  try {
    const res = await fetch(`${TELEGRAM_API_BASE}/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: targetChat,
        text: text.slice(0, 4000),
        ...(replyToMessageId ? { reply_to_message_id: replyToMessageId } : {}),
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      }),
    });
    const data = (await res.json()) as { ok?: boolean; description?: string };
    return {
      ok: Boolean(data.ok),
      description: data.description,
    };
  } catch (error) {
    return {
      ok: false,
      description: error instanceof Error ? error.message : "Telegram API error",
    };
  }
}

export async function answerTelegramCallback(
  botToken: string,
  callbackQueryId: string,
  text: string
): Promise<void> {
  try {
    await fetch(`${TELEGRAM_API_BASE}/bot${botToken.trim()}/answerCallbackQuery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        callback_query_id: callbackQueryId,
        text: text.slice(0, 190),
      }),
    });
  } catch {
    // Ignore transient callback ack errors
  }
}

export async function editTelegramMessageText(
  botToken: string,
  chatId: string,
  messageId: number,
  text: string
): Promise<void> {
  try {
    await fetch(`${TELEGRAM_API_BASE}/bot${botToken.trim()}/editMessageText`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: messageId,
        text: text.slice(0, 4000),
      }),
    });
  } catch {
    // Ignore transient edit errors
  }
}

export async function setTelegramWebhook(
  botToken: string,
  webhookUrl: string
): Promise<TelegramSendResult> {
  const token = botToken.trim();
  if (!token || !webhookUrl) {
    return { ok: false, description: "Missing bot token or webhook URL" };
  }

  try {
    const res = await fetch(`${TELEGRAM_API_BASE}/bot${token}/setWebhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: webhookUrl }),
    });
    const data = (await res.json()) as { ok?: boolean; description?: string };
    return {
      ok: Boolean(data.ok),
      description: data.description,
    };
  } catch (error) {
    return {
      ok: false,
      description: error instanceof Error ? error.message : "Failed to set webhook",
    };
  }
}

export function formatProposalTelegramText(proposal: ApprovalProposal): string {
  const payloadPreview = JSON.stringify(proposal.payload, null, 2).slice(0, 1200);
  return [
    `[${proposal.executiveRole} • ${proposal.executiveName}] Approval Request`,
    `Title: ${proposal.title}`,
    `Platform: ${proposal.platform.toUpperCase()} (${proposal.actionName})`,
    `Summary: ${proposal.summary}`,
    `Reason: ${proposal.reasoning}`,
    "",
    `Payload:\n${payloadPreview}`,
    "",
    `ID: ${proposal.id} (Reply to this message to edit)`,
  ].join("\n");
}

export function buildProposalInlineKeyboard(proposalId: string): TelegramReplyMarkup {
  return {
    inline_keyboard: [
      [
        { text: "✅ Approve & Execute", callback_data: `approve:${proposalId}` },
        { text: "❌ Reject", callback_data: `reject:${proposalId}` },
      ],
    ],
  };
}

export async function notifyProposalOnTelegram(
  executive: Executive,
  proposal: ApprovalProposal,
  overrideChatId?: string,
  replyToMessageId?: number
): Promise<void> {
  const targetChat = overrideChatId?.trim() || executive.telegramChatId?.trim();
  if (!executive.telegramBotToken || !targetChat) return;

  await sendTelegramMessage(
    executive.telegramBotToken,
    targetChat,
    formatProposalTelegramText(proposal),
    replyToMessageId,
    buildProposalInlineKeyboard(proposal.id)
  );
}
