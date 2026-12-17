import { orchestrateBoardCommand } from "./gemini";
import { autoGenerateMediaForProposals } from "./geminiMedia";
import {
  addMessages,
  addProposals,
  appendAuditLog,
  readBoardState,
  updateSchedule,
  upsertKpi,
  upsertVendor,
} from "./store";
import { notifyProposalOnTelegram } from "./telegram";
import { triggerPipecatBriefingCall } from "./voiceCall";
import type { ApprovalProposal, BoardAttachment, BoardMessage, ScheduleItem } from "./types";

const globalForScheduler = globalThis as unknown as {
  __boardSchedulerRunning?: boolean;
};

export async function persistOrchestrationMemory(
  memoryUpdates?: {
    vendors?: Array<{
      name: string;
      category?: string;
      website?: string;
      email?: string;
      priceRange?: string;
      moq?: string;
      status?: "researching" | "contacted" | "quoted" | "approved" | "archived";
      notes?: string;
    }>;
    kpis?: Array<{
      label: string;
      value: string;
      target?: string;
      trend?: "up" | "down" | "flat";
    }>;
  }
): Promise<void> {
  if (!memoryUpdates) return;
  const now = new Date().toISOString();

  for (const v of memoryUpdates.vendors ?? []) {
    if (!v.name?.trim()) continue;
    await upsertVendor({
      id: `vendor_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: v.name.trim(),
      category: v.category?.trim() || "Supplier",
      website: v.website?.trim(),
      email: v.email?.trim(),
      priceRange: v.priceRange?.trim(),
      moq: v.moq?.trim(),
      status: v.status ?? "researching",
      notes: v.notes?.trim(),
      updatedAt: now,
    });
  }

  for (const k of memoryUpdates.kpis ?? []) {
    if (!k.label?.trim() || !k.value?.trim()) continue;
    await upsertKpi({
      id: `kpi_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: k.label.trim(),
      value: k.value.trim(),
      target: k.target?.trim(),
      trend: k.trend ?? "flat",
      updatedAt: now,
    });
  }
}

export async function runScheduledTask(schedule: ScheduleItem): Promise<void> {
  const now = new Date();
  const nextRun = new Date(now.getTime() + schedule.intervalMinutes * 60_000).toISOString();

  await updateSchedule(schedule.id, {
    lastRunAt: now.toISOString(),
    nextRunAt: nextRun,
  });

  const state = await readBoardState();
  const channel = schedule.executiveId ? `exec-${schedule.executiveId}` : "boardroom";

  const triggerMsg: BoardMessage = {
    id: `msg_${Date.now()}_sched`,
    channel,
    senderType: "system",
    content: `[Scheduled Routine: ${schedule.title}] ${schedule.prompt}`,
    timestamp: now.toISOString(),
  };

  const stateWithTrigger = await addMessages([triggerMsg]);
  const orchestration = await orchestrateBoardCommand({
    message: schedule.prompt,
    state: stateWithTrigger,
    targetExecutiveId: schedule.executiveId,
    channel,
  });

  const nowBase = Date.now();
  const rawProposals: ApprovalProposal[] = orchestration.proposals.map((p, idx) => {
    const exec = stateWithTrigger.executives.find((e) => e.id === p.executiveId);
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
  });
  const createdProposals = await autoGenerateMediaForProposals(rawProposals);

  const createdMessages: BoardMessage[] = orchestration.responses.map((r, idx) => {
    const exec = stateWithTrigger.executives.find((e) => e.id === r.executiveId);
    const linkedProposalIds = createdProposals
      .filter((p) => p.executiveId === r.executiveId)
      .map((p) => p.id);

    return {
      id: `msg_${nowBase}_${idx}_sched_exec`,
      channel,
      senderType: "executive",
      executiveId: r.executiveId,
      executiveRole: exec?.role ?? r.executiveId.toUpperCase(),
      executiveName: exec?.name ?? "Executive",
      content: r.content,
      proposalIds: linkedProposalIds.length > 0 ? linkedProposalIds : undefined,
      timestamp: new Date(nowBase + idx + 1).toISOString(),
    };
  });

  if (createdProposals.length > 0) {
    await addProposals(createdProposals);
    for (const proposal of createdProposals) {
      const exec = state.executives.find((e) => e.id === proposal.executiveId);
      if (exec) {
        await notifyProposalOnTelegram(exec, proposal);
      }
    }
  }

  await addMessages(createdMessages);
  await persistOrchestrationMemory(orchestration.memoryUpdates);

  if (/\b(call me|phone call|pipecat|voice briefing|ring me)\b/i.test(schedule.prompt)) {
    const latestSummary = createdMessages.map((m) => `${m.executiveRole}: ${m.content}`).join(" ");
    await triggerPipecatBriefingCall({
      state: await readBoardState(),
      executiveId: schedule.executiveId ?? "ceo",
      force: false,
      customBriefing: latestSummary.slice(0, 800),
    });
  }

  await appendAuditLog({
    id: `audit_${Date.now()}`,
    timestamp: new Date().toISOString(),
    actor: "Scheduler",
    action: "RUN_SCHEDULE",
    target: schedule.title,
    status: "success",
    details: `${createdMessages.length} response(s), ${createdProposals.length} proposal(s) queued.`,
  });
}

async function schedulerTick(): Promise<void> {
  try {
    const state = await readBoardState();
    const nowMs = Date.now();
    for (const sched of state.schedules ?? []) {
      if (!sched.enabled) continue;
      const dueMs = sched.nextRunAt ? Date.parse(sched.nextRunAt) : 0;
      if (!dueMs || dueMs <= nowMs) {
        await runScheduledTask(sched);
      }
    }
  } catch {
    // Keep scheduler loop resilient
  }
}

export function startSchedulerLoop(): void {
  if (globalForScheduler.__boardSchedulerRunning) return;
  globalForScheduler.__boardSchedulerRunning = true;
  setInterval(() => {
    void schedulerTick();
  }, 60_000);
}
