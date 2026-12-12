import { readComposioLiveContext } from "./composio";
import { appendAuditLog, getRuntimeEnv } from "./store";
import { sendTelegramMessage } from "./telegram";
import type { BoardState } from "./types";

export interface VoiceCallResult {
  called: boolean;
  roomUrl?: string;
  skippedReason?: string;
  message: string;
}

export async function checkFounderCalendarFree(
  state: BoardState
): Promise<{ free: boolean; reason?: string }> {
  const calConn = state.connections.find((c) => c.id === "calendar" && c.connected);
  if (!calConn) {
    return { free: true };
  }

  try {
    const rawCal = await readComposioLiveContext([calConn], "calendar events today");
    if (!rawCal) return { free: true };

    const nowMs = Date.now();
    const startMatches = Array.from(
      rawCal.matchAll(/"start":\{"dateTime":"([^"]+)"\}[\s\S]{0,160}?"end":\{"dateTime":"([^"]+)"\}/g)
    );
    for (const m of startMatches) {
      const startMs = Date.parse(m[1]);
      const endMs = Date.parse(m[2]);
      if (!Number.isNaN(startMs) && !Number.isNaN(endMs)) {
        if (nowMs >= startMs && nowMs <= endMs) {
          return {
            free: false,
            reason: `Founder is currently in a calendar event (${m[1]} - ${m[2]}).`,
          };
        }
      }
    }
    return { free: true };
  } catch {
    return { free: true };
  }
}

export async function triggerPipecatBriefingCall(params: {
  state: BoardState;
  executiveId?: string;
  force?: boolean;
  customBriefing?: string;
  boardroomUrl?: string;
}): Promise<VoiceCallResult> {
  const {
    state,
    executiveId = "ceo",
    force = false,
    customBriefing,
    boardroomUrl,
  } = params;

  const pipecatUrl = (
    state.settings.pipecatServerUrl ||
    process.env.PIPECAT_SERVER_URL ||
    ""
  )
    .trim()
    .replace(/\/$/, "");
  const dailyKey = getRuntimeEnv("DAILY_API_KEY");
  const sttKey = getRuntimeEnv("STT_API_KEY");
  const ttsKey = getRuntimeEnv("TTS_API_KEY");

  if (!pipecatUrl) {
    return {
      called: false,
      skippedReason: "missing_pipecat_url",
      message: "Pipecat Server URL is not configured in Settings.",
    };
  }
  if (!dailyKey || !sttKey || !ttsKey) {
    return {
      called: false,
      skippedReason: "missing_voice_keys",
      message: "DAILY_API_KEY, STT_API_KEY, and TTS_API_KEY are required in Settings.",
    };
  }

  if (!force) {
    const cal = await checkFounderCalendarFree(state);
    if (!cal.free) {
      await appendAuditLog({
        id: `audit_${Date.now()}`,
        timestamp: new Date().toISOString(),
        actor: "Pipecat Caller",
        action: "CALL_DEFERRED_BUSY",
        target: "Google Calendar",
        status: "info",
        details: cal.reason,
      });
      return {
        called: false,
        skippedReason: "calendar_busy",
        message: cal.reason || "Founder is currently busy on Google Calendar.",
      };
    }
  }

  const exec =
    state.executives.find((e) => e.id === executiveId) ?? state.executives[0];
  const pendingCount = state.proposals.filter((p) => p.status === "pending").length;
  const pendingTitles = state.proposals
    .filter((p) => p.status === "pending")
    .slice(0, 3)
    .map((p) => `${p.executiveRole}: ${p.title}`)
    .join("; ");
  const recentIdeas = (state.ideas ?? [])
    .slice(0, 2)
    .map((i) => `${i.refinedTitle} (${i.verdict}, ${i.feasibilityScore}/100)`)
    .join("; ");

  const briefingText = [
    customBriefing || "",
    `You have ${pendingCount} pending approval(s)${pendingTitles ? `: ${pendingTitles}` : "."}`,
    recentIdeas ? `Latest verified ideas: ${recentIdeas}.` : "",
    "How would you like to proceed?",
  ]
    .filter(Boolean)
    .join(" ");

  const res = await fetch(`${pipecatUrl}/start-call`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      boardroom_url: boardroomUrl || process.env.PUBLIC_APP_URL || "",
      executive_id: exec.id,
      executive_name: exec.name,
      executive_role: exec.role,
      company_name: state.settings.companyName,
      founder_name: state.settings.founderName,
      briefing_text: briefingText,
      daily_api_key: dailyKey,
      stt_api_key: sttKey,
      tts_api_key: ttsKey,
    }),
  });

  const data = (await res.json()) as {
    ok?: boolean;
    roomUrl?: string;
    detail?: string;
  };

  if (!res.ok || !data.roomUrl) {
    const errMsg = data.detail || `Pipecat server error (${res.status})`;
    await appendAuditLog({
      id: `audit_${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: exec.role,
      action: "PIPECAT_CALL_FAILED",
      target: pipecatUrl,
      status: "error",
      details: errMsg,
    });
    return { called: false, message: errMsg };
  }

  // Send 1-tap Join Call button to Telegram if configured
  const notifyExec =
    (exec.telegramBotToken && exec.telegramChatId ? exec : undefined) ??
    state.executives.find((e) => e.telegramBotToken && e.telegramChatId);
  if (notifyExec?.telegramBotToken && notifyExec?.telegramChatId) {
    await sendTelegramMessage(
      notifyExec.telegramBotToken,
      notifyExec.telegramChatId,
      `📞 ${exec.role} (${exec.name}) is ready for your live Pipecat voice briefing.`,
      undefined,
      {
        inline_keyboard: [
          [{ text: "📞 Join Live Executive Call", url: data.roomUrl }],
        ],
      }
    );
  }

  await appendAuditLog({
    id: `audit_${Date.now()}`,
    timestamp: new Date().toISOString(),
    actor: exec.role,
    action: "PIPECAT_CALL_STARTED",
    target: data.roomUrl,
    status: "success",
    details: "Free WebRTC call room created via Pipecat + Daily.",
  });

  return {
    called: true,
    roomUrl: data.roomUrl,
    message: "Live Pipecat WebRTC call room is ready!",
  };
}
