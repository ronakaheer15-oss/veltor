"use client";

import React, { useState } from "react";
import {
  Clock,
  Play,
  Plus,
  Trash2,
  Pause,
  Loader2,
  Sparkles,
  PhoneCall,
} from "lucide-react";
import type { BoardState } from "@/lib/types";

interface SchedulesViewProps {
  state: BoardState;
  onRefreshState: (nextState: BoardState) => void;
  onToast: (type: "success" | "error", msg: string) => void;
}

const PRESETS = [
  {
    title: "24/7 Monitor & Free-Slot Voice Briefing",
    prompt:
      "Check Gmail, Vendors, and Idea Lab for business updates and new verified ideas, check Google Calendar to see if I am free, and start a Pipecat WebRTC briefing call when I am free.",
    intervalMinutes: 60,
  },
  {
    title: "Smart Inbox Triage & Daily Focus Digest",
    prompt:
      "Scan my live Gmail inbox and Google Calendar for today. Filter out noise, highlight only urgent emails (supplier replies, VIPs, bills) and today's meetings, and queue 1-tap draft replies in Gmail for my approval.",
    intervalMinutes: 1440,
  },
  {
    title: "Supplier Follow-Up & Inbox Check",
    prompt:
      "Check Gmail for any new supplier replies, update our Vendor Tracker with quoted prices/MOQs, and draft follow-ups for unanswered inquiries.",
    intervalMinutes: 360,
  },
  {
    title: "Instagram & Content Cadence Check",
    prompt:
      "Review our brand focus and propose a fresh Instagram post or Reel idea for Veltor queued for my approval.",
    intervalMinutes: 1440,
  },
];

export function SchedulesView({
  state,
  onRefreshState,
  onToast,
}: SchedulesViewProps) {
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [executiveId, setExecutiveId] = useState("");
  const [intervalMinutes, setIntervalMinutes] = useState(1440);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [callingNow, setCallingNow] = useState(false);

  const schedules = state.schedules ?? [];

  const handleCallNow = async () => {
    setCallingNow(true);
    try {
      const res = await fetch("/api/voice-call", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ executiveId: "ceo", force: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to place call.");
      if (data.state) onRefreshState(data.state);
      if (data.result?.roomUrl) {
        window.open(data.result.roomUrl, "_blank", "noopener,noreferrer");
      }
      onToast("success", data.result?.message || "Pipecat call room ready!");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Call failed.");
    } finally {
      setCallingNow(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !prompt.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          prompt: prompt.trim(),
          executiveId: executiveId || undefined,
          intervalMinutes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create schedule.");
      if (data.state) onRefreshState(data.state);
      setTitle("");
      setPrompt("");
      onToast("success", "Proactive schedule created.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Error creating schedule.");
    } finally {
      setCreating(false);
    }
  };

  const handleAction = async (
    id: string,
    opts: { enabled?: boolean; runNow?: boolean }
  ) => {
    setBusyId(id);
    try {
      const res = await fetch("/api/schedules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...opts }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update schedule.");
      if (data.state) onRefreshState(data.state);
      onToast(
        "success",
        opts.runNow ? "Scheduled routine executed." : "Schedule updated."
      );
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Schedule action failed.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/schedules?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete schedule.");
      if (data.state) onRefreshState(data.state);
      onToast("success", "Schedule deleted.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <header className="shrink-0 border-b border-white/[0.07] bg-[#090c14]/90 px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
              <Clock className="h-4.5 w-4.5" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-zinc-100">
                Proactive Schedules &amp; 24/7 Pipecat Briefings
              </h1>
              <p className="text-xs text-zinc-400">
                Automate recurring briefings, inbox checks, and free Pipecat WebRTC voice calls when you&apos;re free on Google Calendar.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={callingNow}
            onClick={handleCallNow}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors disabled:opacity-50"
          >
            {callingNow ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <PhoneCall className="h-3.5 w-3.5" />
            )}
            Call Me Now (CEO Briefing)
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Quick Presets */}
        <section className="max-w-5xl mx-auto space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
            <span>One-Click Routine Templates</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {PRESETS.map((p) => (
              <button
                key={p.title}
                type="button"
                onClick={() => {
                  setTitle(p.title);
                  setPrompt(p.prompt);
                  setIntervalMinutes(p.intervalMinutes);
                }}
                className="text-left rounded-xl border border-white/[0.08] bg-[#0b0e16] p-3.5 hover:border-indigo-500/40 hover:bg-indigo-500/[0.05] transition-colors"
              >
                <div className="text-xs font-semibold text-zinc-100">{p.title}</div>
                <p className="mt-1 text-[11px] text-zinc-400 line-clamp-2">{p.prompt}</p>
              </button>
            ))}
          </div>
        </section>

        {/* Create Form */}
        <form
          onSubmit={handleCreate}
          className="max-w-5xl mx-auto rounded-2xl border border-white/[0.08] bg-[#0b0e16] p-5 space-y-4"
        >
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            New Automated Routine
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Routine title (e.g. Morning Briefing)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#07090e] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
              required
            />
            <select
              value={executiveId}
              onChange={(e) => setExecutiveId(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#07090e] px-3 py-2 text-xs text-zinc-100 focus:border-indigo-500/50 focus:outline-none"
            >
              <option value="">Auto-Route (All Execs)</option>
              {state.executives.map((exec) => (
                <option key={exec.id} value={exec.id}>
                  {exec.role} — {exec.name}
                </option>
              ))}
            </select>
            <select
              value={intervalMinutes}
              onChange={(e) => setIntervalMinutes(Number(e.target.value))}
              className="rounded-lg border border-white/10 bg-[#07090e] px-3 py-2 text-xs text-zinc-100 focus:border-indigo-500/50 focus:outline-none"
            >
              <option value={15}>Every 15 minutes</option>
              <option value={60}>Every 1 hour</option>
              <option value={360}>Every 6 hours</option>
              <option value={1440}>Daily (Every 24 hours)</option>
              <option value={10080}>Weekly</option>
            </select>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <textarea
              rows={2}
              placeholder="Instruction for executives to run on schedule..."
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="flex-1 rounded-lg border border-white/10 bg-[#07090e] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
              required
            />
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-400 transition-colors disabled:opacity-50 shrink-0"
            >
              {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Add Schedule
            </button>
          </div>
        </form>

        {/* Active Schedules List */}
        <section className="max-w-5xl mx-auto space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Configured Routines ({schedules.length})
          </h2>
          {schedules.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/10 bg-[#0b0e16]/60 p-8 text-center text-xs text-zinc-500">
              No scheduled routines yet. Pick a template above or create one.
            </div>
          ) : (
            <div className="space-y-3">
              {schedules.map((sched) => {
                const isBusy = busyId === sched.id;
                return (
                  <div
                    key={sched.id}
                    className="rounded-2xl border border-white/[0.08] bg-[#0b0e16] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-zinc-100">
                          {sched.title}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                            sched.enabled
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                              : "border-zinc-700 bg-zinc-800 text-zinc-400"
                          }`}
                        >
                          {sched.enabled ? "Active" : "Paused"}
                        </span>
                        <span className="text-[11px] text-zinc-500">
                          Every {sched.intervalMinutes >= 60 ? `${Math.round(sched.intervalMinutes / 60)}h` : `${sched.intervalMinutes}m`}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400">{sched.prompt}</p>
                      <div className="text-[10px] text-zinc-500 flex gap-3">
                        <span>
                          Last run: {sched.lastRunAt ? new Date(sched.lastRunAt).toLocaleString() : "Never"}
                        </span>
                        {sched.nextRunAt && sched.enabled && (
                          <span>Next: {new Date(sched.nextRunAt).toLocaleString()}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAction(sched.id, { runNow: true })}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/20 border border-indigo-500/30 px-2.5 py-1.5 text-xs font-medium text-indigo-300 hover:bg-indigo-500/30 disabled:opacity-50"
                      >
                        {isBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
                        Run Now
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAction(sched.id, { enabled: !sched.enabled })}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/[0.08] disabled:opacity-50"
                      >
                        <Pause className="h-3 w-3" />
                        {sched.enabled ? "Pause" : "Resume"}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(sched.id)}
                        className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                        aria-label="Delete schedule"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
