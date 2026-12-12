import { readComposioLiveContext } from "./composio";
import { appendAuditLog, getRuntimeEnv } from "./store";
import type { BoardState } from "./types";

export interface VoiceCallResult {
  called: boolean;
  callId?: string;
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
    // Look for ISO start/end pairs in the returned calendar JSON snippet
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

export async function triggerBlandBriefingCall(params: {
  state: BoardState;
  executiveId?: string;
  force?: boolean;
  customBriefing?: string;
}): Promise<VoiceCallResult> {
  const { state, executiveId = "ceo", force = false, customBriefing } = params;
  const blandKey = getRuntimeEnv("BLAND_API_KEY");
  const phone = state.settings.founderPhone?.trim();

  if (!blandKey) {
    return {
      called: false,
      skippedReason: "missing_bland_key",
      message: "BLAND_API_KEY is not configured in Settings.",
    };
  }
  if (!phone) {
    return {
      called: false,
      skippedReason: "missing_phone",
      message: "Founder phone number is not set in Settings.",
    };
  }

  if (!force) {
    const cal = await checkFounderCalendarFree(state);
    if (!cal.free) {
      await appendAuditLog({
        id: `audit_${Date.now()}`,
        timestamp: new Date().toISOString(),
        actor: "Bland AI Caller",
        action: "CALL_DEFERRED_BUSY",
        target: phone,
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
  const vendorCount = (state.vendors ?? []).length;

  const taskPrompt = [
    `You are ${exec.name}, ${exec.title} at ${state.settings.companyName}, calling the founder ${state.settings.founderName} with a concise live executive briefing.`,
    state.settings.businessContext?.trim()
      ? `Business Context: ${state.settings.businessContext.trim()}`
      : "",
    customBriefing ? `Latest Update: ${customBriefing}` : "",
    `Pending Approvals (${pendingCount}): ${pendingTitles || "None right now."}`,
    `Tracked Suppliers/Vendors: ${vendorCount}.`,
    recentIdeas ? `Verified New Ideas from Idea Lab: ${recentIdeas}.` : "",
    "Keep the call natural, crisp, and under 2 minutes unless the founder asks follow-up questions. Ask if they want you to queue any new actions or explore any of the verified ideas.",
  ]
    .filter(Boolean)
    .join("\n");

  const res = await fetch("https://api.bland.ai/v1/calls", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: blandKey,
    },
    body: JSON.stringify({
      phone_number: phone,
      task: taskPrompt,
      first_sentence: `Hi ${state.settings.founderName}, this is ${exec.name}, your ${exec.role} at ${state.settings.companyName}. You have a free window on your calendar—here's your quick business briefing.`,
      wait_for_greeting: true,
      record: true,
    }),
  });

  const data = (await res.json()) as {
    status?: string;
    call_id?: string;
    message?: string;
  };

  if (!res.ok) {
    const errMsg = data.message || `Bland AI error (${res.status})`;
    await appendAuditLog({
      id: `audit_${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: exec.role,
      action: "BLAND_CALL_FAILED",
      target: phone,
      status: "error",
      details: errMsg,
    });
    return { called: false, message: errMsg };
  }

  await appendAuditLog({
    id: `audit_${Date.now()}`,
    timestamp: new Date().toISOString(),
    actor: exec.role,
    action: "BLAND_CALL_INITIATED",
    target: phone,
    status: "success",
    details: `Call ID: ${data.call_id ?? "started"}`,
  });

  return {
    called: true,
    callId: data.call_id,
    message: `Outbound briefing call initiated to ${phone} via Bland AI.`,
  };
}
