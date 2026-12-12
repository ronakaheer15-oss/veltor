import type { ApprovalProposal, Executive } from "./types";

const TELEGRAM_API_BASE = "https://api.telegram.org";

export interface TelegramSendResult {
  ok: boolean;
  description?: string;
}

export interface TelegramInlineButton {
  text: string;
  callback_data?: string;
  url?: string;
}

export interface TelegramReplyMarkup {
  inline_keyboard: TelegramInlineButton[][];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function sendTelegramMessage(
  botToken: string,
  chatId: string,
  text: string,
  replyToMessageId?: number,
  replyMarkup?: TelegramReplyMarkup,
  parseMode?: "HTML"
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
        ...(parseMode ? { parse_mode: parseMode } : {}),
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
  const entries = Object.entries(proposal.payload ?? {})
    .slice(0, 4)
    .map(([k, v]) => {
      const val = typeof v === "string" ? v : JSON.stringify(v);
      const shortVal = val.length > 160 ? `${val.slice(0, 157)}...` : val;
      return `• ${k}: ${shortVal}`;
    });

  return [
    `📋 [${proposal.executiveRole}] ${proposal.title}`,
    `Platform: ${proposal.platform.toUpperCase()}`,
    proposal.summary,
    ...(entries.length > 0 ? ["", ...entries] : []),
    "",
    `ID: ${proposal.id} (Reply to edit)`,
  ].join("\n");
}

export function formatExecutiveReplyTelegram(
  role: string,
  name: string,
  content: string
): string {
  const compact = content.trim().slice(0, 800);
  return `<b>${escapeHtml(role)} · ${escapeHtml(name)}</b>\n${escapeHtml(compact)}`;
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
