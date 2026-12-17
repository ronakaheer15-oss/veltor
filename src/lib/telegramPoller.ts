import { executeProposalAction } from "./composio";
import { orchestrateBoardCommand } from "./gemini";
import { autoGenerateMediaForProposals } from "./geminiMedia";
import {
  addMessage,
  addMessages,
  addProposals,
  readBoardState,
  updateExecutive,
  updateProposal,
} from "./store";
import {
  answerTelegramCallback,
  buildProposalInlineKeyboard,
  editTelegramMessageText,
  formatExecutiveReplyTelegram,
  formatProposalTelegramText,
  sendProposalWithMediaToTelegram,
  sendTelegramMessage,
} from "./telegram";
import type { ApprovalProposal, BoardAttachment, BoardMessage } from "./types";

interface PollerEntry {
  token: string;
  offset: number;
  running: boolean;
  initialized: boolean;
  botUsername?: string;
}

const globalForTelegram = globalThis as unknown as {
  __telegramPollers?: Map<string, PollerEntry>;
  __telegramWebhooks?: Map<string, string>;
};

export interface TelegramUpdatePayload {
  update_id?: number;
  callback_query?: {
    id: string;
    data?: string;
    message?: {
      message_id: number;
      chat?: { id: number | string };
    };
  };
  message?: {
    message_id: number;
    chat?: { id: number | string; type?: string };
    text?: string;
    caption?: string;
    photo?: Array<{ file_id: string }>;
    voice?: { file_id: string; mime_type?: string };
    audio?: { file_id: string; mime_type?: string };
    reply_to_message?: {
      text?: string;
      from?: { username?: string };
    };
  };
}

function getPollerMap(): Map<string, PollerEntry> {
  if (!globalForTelegram.__telegramPollers) {
    globalForTelegram.__telegramPollers = new Map<string, PollerEntry>();
  }
  return globalForTelegram.__telegramPollers;
}

function getWebhookMap(): Map<string, string> {
  if (!globalForTelegram.__telegramWebhooks) {
    globalForTelegram.__telegramWebhooks = new Map<string, string>();
  }
  return globalForTelegram.__telegramWebhooks;
}

async function downloadTelegramFile(
  botToken: string,
  fileId: string,
  fallbackMime: string,
  fileNamePrefix: string
): Promise<BoardAttachment | null> {
  try {
    const fileRes = await fetch(
      `https://api.telegram.org/bot${botToken}/getFile?file_id=${encodeURIComponent(fileId)}`,
      { cache: "no-store" }
    );
    const fileData = (await fileRes.json()) as {
      ok?: boolean;
      result?: { file_path?: string };
    };
    const filePath = fileData.result?.file_path;
    if (!fileData.ok || !filePath) return null;

    const dlRes = await fetch(
      `https://api.telegram.org/file/bot${botToken}/${filePath}`,
      { cache: "no-store" }
    );
    if (!dlRes.ok) return null;
    const buf = Buffer.from(await dlRes.arrayBuffer());
    const ext = filePath.split(".").pop()?.toLowerCase() ?? "bin";
    const mimeType =
      ext === "png"
        ? "image/png"
        : ext === "webp"
          ? "image/webp"
          : ext === "jpg" || ext === "jpeg"
            ? "image/jpeg"
            : ext === "oga" || ext === "ogg"
              ? "audio/ogg"
              : ext === "mp3"
                ? "audio/mpeg"
                : fallbackMime;
    return {
      name: `${fileNamePrefix}.${ext}`,
      mimeType,
      dataUrl: `data:${mimeType};base64,${buf.toString("base64")}`,
    };
  } catch {
    return null;
  }
}

async function handleProposalReplyEdit(opts: {
  botToken: string;
  chatId: string;
  messageId: number;
  proposalId: string;
  editInstruction: string;
}): Promise<boolean> {
  const { botToken, chatId, messageId, proposalId, editInstruction } = opts;
  const state = await readBoardState();
  const proposal = state.proposals.find((p) => p.id === proposalId);
  if (!proposal || proposal.status !== "pending") return false;

  const { getRuntimeEnv } = await import("./store");
  const apiKey = getRuntimeEnv("GEMINI_API_KEY");
  if (!apiKey) return false;

  try {
    const { GoogleGenAI } = await import("@google/genai");
    const ai = new GoogleGenAI({ apiKey });
    const res = await ai.models.generateContent({
      model: state.settings.llmModel || "gemini-2.5-flash",
      contents: `Original Proposal:\nTitle: ${proposal.title}\nSummary: ${proposal.summary}\nAction: ${proposal.actionName}\nPayload: ${JSON.stringify(proposal.payload)}\n\nFounder Edit Instruction: "${editInstruction}"\n\nReturn strictly JSON: { "title": "...", "summary": "...", "payload": { ... }, "executeNow": boolean }`,
      config: { responseMimeType: "application/json", temperature: 0.2 },
    });
    const parsed = JSON.parse(res.text?.trim() || "{}") as {
      title?: string;
      summary?: string;
      payload?: Record<string, unknown>;
      executeNow?: boolean;
    };

    const nextTitle = parsed.title?.trim() || proposal.title;
    const nextSummary = parsed.summary?.trim() || proposal.summary;
    const nextPayload =
      parsed.payload && typeof parsed.payload === "object"
        ? parsed.payload
        : proposal.payload;

    const { proposal: updated } = await updateProposal(proposal.id, {
      title: nextTitle,
      summary: nextSummary,
      payload: nextPayload,
    });
    const targetProposal = updated ?? {
      ...proposal,
      title: nextTitle,
      summary: nextSummary,
      payload: nextPayload,
    };

    if (parsed.executeNow) {
      const execResult = await executeProposalAction(targetProposal, state.connections);
      await updateProposal(proposal.id, {
        status: execResult.success ? "executed" : "failed",
        decidedAt: new Date().toISOString(),
        executionResult: execResult.output,
      });
      await sendTelegramMessage(
        botToken,
        chatId,
        `${formatProposalTelegramText(targetProposal)}\n\n${
          execResult.success ? "✅ UPDATED & EXECUTED" : "⚠️ EXECUTION FAILED"
        }: ${execResult.output}`,
        messageId
      );
      return true;
    }

    await sendTelegramMessage(
      botToken,
      chatId,
      `✏️ Updated Proposal:\n\n${formatProposalTelegramText(targetProposal)}`,
      messageId,
      buildProposalInlineKeyboard(targetProposal.id)
    );
    return true;
  } catch {
    return false;
  }
}

async function processTelegramText(opts: {
  executiveId: string;
  chatId: string;
  chatType: string;
  messageId: number;
  incomingText: string;
  botToken: string;
  botUsername?: string;
  replyToUsername?: string;
  attachments?: BoardAttachment[];
}): Promise<void> {
  const {
    executiveId,
    chatId,
    chatType,
    messageId,
    incomingText,
    botToken,
    botUsername,
    replyToUsername,
    attachments = [],
  } = opts;

  const state = await readBoardState();
  const executive = state.executives.find((e) => e.id === executiveId);
  if (!executive) return;

  const isGroup = chatType === "group" || chatType === "supergroup";

  if (isGroup) {
    const lower = incomingText.toLowerCase();
    const cleanBotUser = (botUsername ?? executive.telegramBotUsername ?? "")
      .replace(/^@/, "")
      .toLowerCase();
    const roleTag = `@${executive.role.toLowerCase()}`;
    const mentionedThisBot =
      (cleanBotUser && lower.includes(`@${cleanBotUser}`)) ||
      lower.includes(roleTag) ||
      (cleanBotUser &&
        replyToUsername &&
        replyToUsername.replace(/^@/, "").toLowerCase() === cleanBotUser);

    // In a group meeting, respond if this specific bot/role was tagged or replied to,
    // OR if no bot was tagged at all and this is the CEO (board chair).
    const anyAtMention = /@\w+/.test(lower);
    if (!mentionedThisBot && (anyAtMention || executive.id !== "ceo")) {
      return;
    }
  } else if (!executive.telegramChatId) {
    await updateExecutive(executive.id, { telegramChatId: chatId });
  }

  // Allow triggering a free Pipecat WebRTC call directly from Telegram (/call or "call me")
  if (/^\/call\b|\b(call me|start voice call|voice call)\b/i.test(incomingText)) {
    const { triggerPipecatBriefingCall } = await import("./voiceCall");
    const callRes = await triggerPipecatBriefingCall({
      state,
      executiveId: executive.id,
      force: true,
    });
    if (!callRes.called) {
      await sendTelegramMessage(
        botToken,
        chatId,
        `Could not start Pipecat call: ${callRes.message}`,
        isGroup ? messageId : undefined
      );
    }
    return;
  }

  const channel = isGroup ? "boardroom" : `exec-${executive.id}`;
  const cleanText = incomingText
    .replace(/@\w+/g, (m) => m)
    .trim();

  const founderMsg: BoardMessage = {
    id: `msg_${Date.now()}_tg_founder`,
    channel,
    senderType: "founder",
    content: `[Telegram${isGroup ? " Group" : ""}] ${cleanText}`,
    attachments: attachments.length > 0 ? attachments : undefined,
    timestamp: new Date().toISOString(),
  };

  const stateWithFounder = await addMessages([founderMsg]);

  const orchestration = await orchestrateBoardCommand({
    message: cleanText,
    state: stateWithFounder,
    targetExecutiveId: isGroup && executive.id === "ceo" ? undefined : executive.id,
    channel,
    attachments,
  });

  const nowBase = Date.now();
  const rawProposals: ApprovalProposal[] = orchestration.proposals.map(
    (p, idx) => {
      const exec = stateWithFounder.executives.find(
        (e) => e.id === p.executiveId
      );
      return {
        id: `prop_${nowBase}_${idx}`,
        executiveId: p.executiveId,
        executiveRole: exec?.role ?? p.executiveId.toUpperCase(),
        executiveName: exec?.name ?? "Executive",
        platform: p.platform,
        actionName: p.actionName,
        title: p.title,
        summary: p.summary,
        payload: p.payload,
        reasoning: p.reasoning,
        status: "pending",
        createdAt: new Date(nowBase + idx).toISOString(),
      };
    }
  );
  const createdProposals = await autoGenerateMediaForProposals(rawProposals);

  const createdMessages: BoardMessage[] = orchestration.responses.map(
    (r, idx) => {
      const exec = stateWithFounder.executives.find(
        (e) => e.id === r.executiveId
      );
      const linkedProposalIds = createdProposals
        .filter((p) => p.executiveId === r.executiveId)
        .map((p) => p.id);

      return {
        id: `msg_${nowBase}_${idx}_tg_exec`,
        channel,
        senderType: "executive",
        executiveId: r.executiveId,
        executiveRole: exec?.role ?? r.executiveId.toUpperCase(),
        executiveName: exec?.name ?? "Executive",
        content: r.content,
        proposalIds: linkedProposalIds.length > 0 ? linkedProposalIds : undefined,
        timestamp: new Date(nowBase + idx + 1).toISOString(),
      };
    }
  );

  if (createdProposals.length > 0) {
    await addProposals(createdProposals);
  }
  await addMessages(createdMessages);

  if (createdMessages.length === 0) {
    await sendTelegramMessage(
      botToken,
      chatId,
      "Directive received.",
      isGroup ? messageId : undefined
    );
  } else {
    for (const m of createdMessages) {
      const msgExec = stateWithFounder.executives.find(
        (e) => e.id === m.executiveId
      );
      const targetToken = msgExec?.telegramBotToken?.trim() || botToken;
      const targetChat = isGroup
        ? chatId
        : msgExec?.telegramBotToken?.trim() && msgExec?.telegramChatId?.trim()
          ? msgExec.telegramChatId.trim()
          : chatId;

      await sendTelegramMessage(
        targetToken,
        targetChat,
        formatExecutiveReplyTelegram(
          m.executiveRole ?? executive.role,
          m.executiveName ?? executive.name,
          m.content
        ),
        isGroup ? messageId : undefined,
        undefined,
        "HTML"
      );
    }
  }

  for (const proposal of createdProposals) {
    const propExec = stateWithFounder.executives.find(
      (e) => e.id === proposal.executiveId
    );
    const targetToken = propExec?.telegramBotToken?.trim() || botToken;
    const targetChat = isGroup
      ? chatId
      : propExec?.telegramBotToken?.trim() && propExec?.telegramChatId?.trim()
        ? propExec.telegramChatId.trim()
        : chatId;

    await sendProposalWithMediaToTelegram(
      targetToken,
      targetChat,
      proposal,
      isGroup ? messageId : undefined
    );
  }
}

async function processTelegramCallback(opts: {
  botToken: string;
  callbackQueryId: string;
  data: string;
  chatId: string;
  messageId: number;
}): Promise<void> {
  const { botToken, callbackQueryId, data, chatId, messageId } = opts;
  const [decision, proposalId] = data.split(":");
  if ((decision !== "approve" && decision !== "reject") || !proposalId) {
    await answerTelegramCallback(botToken, callbackQueryId, "Invalid action.");
    return;
  }

  const state = await readBoardState();
  const proposal = state.proposals.find((p) => p.id === proposalId);
  if (!proposal) {
    await answerTelegramCallback(botToken, callbackQueryId, "Proposal not found.");
    return;
  }

  if (proposal.status !== "pending") {
    await answerTelegramCallback(
      botToken,
      callbackQueryId,
      `Already ${proposal.status}.`
    );
    return;
  }

  const decidedAt = new Date().toISOString();

  if (decision === "reject") {
    await updateProposal(proposal.id, { status: "rejected", decidedAt });
    await addMessage({
      id: `msg_${Date.now()}_tg_sys`,
      channel: "boardroom",
      senderType: "system",
      content: `${state.settings.founderName} rejected via Telegram: "${proposal.title}" (${proposal.executiveRole} · ${proposal.platform}).`,
      timestamp: decidedAt,
    });
    await answerTelegramCallback(botToken, callbackQueryId, "Rejected.");
    await editTelegramMessageText(
      botToken,
      chatId,
      messageId,
      `${formatProposalTelegramText(proposal)}\n\n❌ REJECTED via Telegram`
    );
    return;
  }

  const execution = await executeProposalAction(proposal, state.connections);
  const nextStatus = execution.success ? "executed" : "failed";

  await updateProposal(proposal.id, {
    status: nextStatus,
    decidedAt,
    executionResult: execution.output,
  });

  await addMessage({
    id: `msg_${Date.now()}_tg_sys`,
    channel: "boardroom",
    senderType: "system",
    content: execution.success
      ? `${state.settings.founderName} approved & executed via Telegram: "${proposal.title}" — ${execution.output}`
      : `${state.settings.founderName} approved "${proposal.title}" via Telegram, but execution failed: ${execution.output}`,
    timestamp: decidedAt,
  });

  await answerTelegramCallback(
    botToken,
    callbackQueryId,
    execution.success ? "Approved & executed!" : "Approved, but execution failed."
  );

  await editTelegramMessageText(
    botToken,
    chatId,
    messageId,
    `${formatProposalTelegramText(proposal)}\n\n${
      execution.success ? "✅ APPROVED & EXECUTED" : "⚠️ EXECUTION FAILED"
    }: ${execution.output}`
  );
}

export async function handleTelegramUpdate(
  executiveId: string,
  upd: TelegramUpdatePayload,
  botToken: string,
  botUsername?: string
): Promise<void> {
  if (upd.callback_query?.data && upd.callback_query.message?.chat?.id) {
    await processTelegramCallback({
      botToken,
      callbackQueryId: upd.callback_query.id,
      data: upd.callback_query.data,
      chatId: String(upd.callback_query.message.chat.id),
      messageId: upd.callback_query.message.message_id,
    });
    return;
  }

  const msg = upd.message;
  const chatId = msg?.chat?.id ? String(msg.chat.id) : "";
  const chatType = msg?.chat?.type ?? "private";

  // Check if replying to an existing proposal card to edit it
  const replyText = msg?.reply_to_message?.text ?? "";
  const propMatch = replyText.match(/ID:\s*(prop_[A-Za-z0-9_]+)/);
  if (propMatch && msg?.text?.trim() && chatId) {
    const handled = await handleProposalReplyEdit({
      botToken,
      chatId,
      messageId: msg.message_id,
      proposalId: propMatch[1],
      editInstruction: msg.text.trim(),
    });
    if (handled) return;
  }

  const photoList = msg?.photo;
  const largestPhoto =
    photoList && photoList.length > 0 ? photoList[photoList.length - 1] : undefined;
  const voiceFile = msg?.voice ?? msg?.audio;
  const text =
    msg?.text?.trim() ||
    msg?.caption?.trim() ||
    (largestPhoto
      ? "Analyze this sample image, find suppliers, and estimate pricing."
      : voiceFile
        ? "Process this voice command and route to the appropriate executive."
        : "");

  if (text && chatId && msg) {
    const attachments: BoardAttachment[] = [];
    if (largestPhoto?.file_id) {
      const att = await downloadTelegramFile(
        botToken,
        largestPhoto.file_id,
        "image/jpeg",
        "telegram-sample"
      );
      if (att) attachments.push(att);
    }
    if (voiceFile?.file_id) {
      const att = await downloadTelegramFile(
        botToken,
        voiceFile.file_id,
        voiceFile.mime_type || "audio/ogg",
        "telegram-voice"
      );
      if (att) attachments.push(att);
    }
    await processTelegramText({
      executiveId,
      chatId,
      chatType,
      messageId: msg.message_id,
      incomingText: text,
      botToken,
      botUsername,
      replyToUsername: msg.reply_to_message?.from?.username,
      attachments,
    });
  }
}

async function pollLoop(executiveId: string, entry: PollerEntry): Promise<void> {
  if (!entry.initialized) {
    try {
      await fetch(
        `https://api.telegram.org/bot${entry.token}/deleteWebhook?drop_pending_updates=false`,
        { method: "POST" }
      );
      const meRes = await fetch(
        `https://api.telegram.org/bot${entry.token}/getMe`,
        { cache: "no-store" }
      );
      if (meRes.ok) {
        const meData = (await meRes.json()) as {
          ok?: boolean;
          result?: { username?: string };
        };
        if (meData.ok && meData.result?.username) {
          entry.botUsername = meData.result.username;
        }
      }
    } catch {
      // Ignore transient startup error
    }
    entry.initialized = true;
  }

  while (entry.running) {
    try {
      const url = `https://api.telegram.org/bot${entry.token}/getUpdates?timeout=20&offset=${entry.offset}`;
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) {
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }

      const data = (await res.json()) as {
        ok?: boolean;
        result?: Array<TelegramUpdatePayload & { update_id: number }>;
      };

      if (data.ok && Array.isArray(data.result)) {
        for (const upd of data.result) {
          entry.offset = Math.max(entry.offset, upd.update_id + 1);
          await handleTelegramUpdate(
            executiveId,
            upd,
            entry.token,
            entry.botUsername
          );
        }
      }
    } catch {
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

export async function syncTelegramPollers(): Promise<void> {
  const state = await readBoardState();
  const publicUrl = (
    process.env.PUBLIC_APP_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    ""
  )
    .trim()
    .replace(/\/$/, "");

  const pollers = getPollerMap();
  const webhooks = getWebhookMap();

  // In production on Render (public HTTPS URL available), register Telegram Webhooks
  // so Telegram wakes the server immediately even if free-tier Render slept!
  if (publicUrl.startsWith("https://")) {
    for (const [, entry] of pollers.entries()) {
      entry.running = false;
    }
    pollers.clear();

    for (const exec of state.executives) {
      const token = exec.telegramBotToken?.trim();
      if (!token) continue;
      const targetHook = `${publicUrl}/api/telegram/${exec.id}`;
      if (webhooks.get(exec.id) === `${token}|${targetHook}`) {
        continue;
      }
      try {
        await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: targetHook }),
        });
        webhooks.set(exec.id, `${token}|${targetHook}`);
      } catch {
        // Retry on next sync
      }
    }
    return;
  }

  const activeExecIds = new Set<string>();

  for (const exec of state.executives) {
    const token = exec.telegramBotToken?.trim();
    if (!token) continue;
    activeExecIds.add(exec.id);

    const existing = pollers.get(exec.id);
    if (existing && existing.token === token && existing.running) {
      continue;
    }

    if (existing) {
      existing.running = false;
    }

    const entry: PollerEntry = {
      token,
      offset: 0,
      running: true,
      initialized: false,
      botUsername: exec.telegramBotUsername,
    };
    pollers.set(exec.id, entry);
    void pollLoop(exec.id, entry);
  }

  for (const [execId, entry] of pollers.entries()) {
    if (!activeExecIds.has(execId)) {
      entry.running = false;
      pollers.delete(execId);
    }
  }
}
