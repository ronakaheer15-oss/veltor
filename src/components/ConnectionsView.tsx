"use client";

import React, { useState } from "react";
import {
  PlugZap,
  CheckCircle2,
  RefreshCw,
  ExternalLink,
  Shield,
  Loader2,
  Unplug,
  Send,
  Save,
} from "lucide-react";
import type { BoardState, PlatformId } from "@/lib/types";
import { ALL_PLATFORMS, PLATFORM_META } from "./ui/PlatformBadge";

interface ConnectionsViewProps {
  state: BoardState;
  onConnectionAction: (
    platformId: PlatformId,
    action: "connect" | "disconnect" | "sync"
  ) => Promise<void>;
  onToggleExecPlatform: (
    executiveId: string,
    platformId: PlatformId,
    enabled: boolean
  ) => Promise<void>;
  onUpdateExecutiveTelegram: (
    executiveId: string,
    telegram: {
      telegramBotToken: string;
      telegramBotUsername: string;
      telegramChatId: string;
    }
  ) => Promise<void>;
}

export function ConnectionsView({
  state,
  onConnectionAction,
  onToggleExecPlatform,
  onUpdateExecutiveTelegram,
}: ConnectionsViewProps) {
  const [busyPlatform, setBusyPlatform] = useState<string | null>(null);
  const [busyCell, setBusyCell] = useState<string | null>(null);
  const [savingTelegramId, setSavingTelegramId] = useState<string | null>(null);
  const [telegramDrafts, setTelegramDrafts] = useState<
    Record<
      string,
      { telegramBotToken: string; telegramBotUsername: string; telegramChatId: string }
    >
  >({});

  const handleAction = async (
    platformId: PlatformId,
    action: "connect" | "disconnect" | "sync"
  ) => {
    setBusyPlatform(`${platformId}-${action}`);
    try {
      await onConnectionAction(platformId, action);
    } finally {
      setBusyPlatform(null);
    }
  };

  const handleToggle = async (
    executiveId: string,
    platformId: PlatformId,
    currentlyAllowed: boolean
  ) => {
    const key = `${executiveId}-${platformId}`;
    setBusyCell(key);
    try {
      await onToggleExecPlatform(executiveId, platformId, !currentlyAllowed);
    } finally {
      setBusyCell(null);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <header className="shrink-0 border-b border-white/[0.07] bg-[#090c14]/90 px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <PlugZap className="h-4.5 w-4.5" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-zinc-100">
                Composio Integrations &amp; Access Matrix
              </h1>
              <p className="text-xs text-zinc-400">
                Connect external platforms via Composio OAuth and govern which
                executives can propose actions on each channel.
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
              state.settings.hasComposioKey
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-amber-500/30 bg-amber-500/10 text-amber-300"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                state.settings.hasComposioKey ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            {state.settings.hasComposioKey
              ? "Composio Live OAuth"
              : "Composio Key Required"}
          </span>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-6 space-y-8">
        {/* Platform Cards */}
        <section className="max-w-6xl mx-auto space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Connected Platforms
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {state.connections.map((conn) => {
              const meta = PLATFORM_META[conn.id];
              const Icon = meta.Icon;
              const isConnecting = busyPlatform === `${conn.id}-connect`;
              const isDisconnecting = busyPlatform === `${conn.id}-disconnect`;
              const isSyncing = busyPlatform === `${conn.id}-sync`;

              return (
                <div
                  key={conn.id}
                  className={`rounded-2xl border p-4 transition-all flex flex-col justify-between gap-4 ${
                    conn.connected
                      ? "border-emerald-500/25 bg-[#0c111a]"
                      : "border-white/[0.07] bg-[#0b0e16]"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-xl border ${meta.iconBgClass}`}
                        >
                          <Icon className="h-5 w-5" />
                        </div>
                        <div>
                          <h3 className="text-sm font-semibold text-zinc-100">
                            {conn.name}
                          </h3>
                          <span className="font-mono text-[10px] text-zinc-500">
                            composio/{conn.composioAppName}
                          </span>
                        </div>
                      </div>

                      {conn.connected ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Connected
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-zinc-400">
                          Not Connected
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-zinc-400 leading-relaxed">
                      {conn.description}
                    </p>

                    {conn.connected && conn.connectedAccountId && (
                      <div className="rounded-lg bg-white/[0.025] border border-white/[0.05] px-2.5 py-1.5 text-[11px] text-zinc-400 flex items-center justify-between">
                        <span className="truncate font-mono">
                          ID: {conn.connectedAccountId}
                        </span>
                        {conn.lastSyncedAt && (
                          <span className="text-zinc-500 shrink-0 ml-2">
                            Synced{" "}
                            {new Date(conn.lastSyncedAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/[0.06]">
                    {conn.connected ? (
                      <>
                        <button
                          type="button"
                          disabled={busyPlatform !== null}
                          onClick={() => handleAction(conn.id, "sync")}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/[0.08] transition-colors disabled:opacity-50"
                        >
                          {isSyncing ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5" />
                          )}
                          Sync
                        </button>
                        <button
                          type="button"
                          disabled={busyPlatform !== null}
                          onClick={() => handleAction(conn.id, "disconnect")}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition-colors disabled:opacity-50"
                        >
                          {isDisconnecting ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Unplug className="h-3.5 w-3.5" />
                          )}
                          Disconnect
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busyPlatform !== null}
                        onClick={() => handleAction(conn.id, "connect")}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-400 transition-colors disabled:opacity-50"
                      >
                        {isConnecting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ExternalLink className="h-3.5 w-3.5" />
                        )}
                        Connect {conn.name}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Executive Access Matrix */}
        <section className="max-w-6xl mx-auto space-y-3">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-indigo-400" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Executive Access Matrix
            </h2>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#0b0e16] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.07] bg-white/[0.02]">
                    <th className="py-3.5 px-4 text-xs font-semibold text-zinc-300">
                      Executive
                    </th>
                    {ALL_PLATFORMS.map((pid) => {
                      const meta = PLATFORM_META[pid];
                      const Icon = meta.Icon;
                      return (
                        <th
                          key={pid}
                          className="py-3.5 px-3 text-center text-xs font-medium text-zinc-300"
                        >
                          <div className="inline-flex flex-col items-center gap-1">
                            <Icon className="h-4 w-4 text-zinc-400" />
                            <span>{meta.label}</span>
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {state.executives.map((exec) => (
                    <tr
                      key={exec.id}
                      className="hover:bg-white/[0.02] transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold"
                            style={{
                              backgroundColor: `${exec.avatarColor}20`,
                              border: `1px solid ${exec.avatarColor}50`,
                              color: exec.avatarColor,
                            }}
                          >
                            {exec.role}
                          </div>
                          <div>
                            <div className="text-xs font-semibold text-zinc-100">
                              {exec.name}
                            </div>
                            <div className="text-[11px] text-zinc-500">
                              {exec.title}
                            </div>
                          </div>
                        </div>
                      </td>

                      {ALL_PLATFORMS.map((pid) => {
                        const allowed = exec.allowedPlatforms.includes(pid);
                        const cellKey = `${exec.id}-${pid}`;
                        const isBusy = busyCell === cellKey;

                        return (
                          <td key={pid} className="py-3 px-3 text-center">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggle(exec.id, pid, allowed)}
                              aria-label={`Toggle ${pid} access for ${exec.role}`}
                              className={`inline-flex h-6 w-10 items-center rounded-full p-0.5 transition-colors ${
                                allowed
                                  ? "bg-indigo-500 justify-end"
                                  : "bg-zinc-800 justify-start"
                              } ${isBusy ? "opacity-60" : "hover:opacity-90"}`}
                            >
                              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-sm">
                                {isBusy && (
                                  <Loader2 className="h-3 w-3 animate-spin text-zinc-900" />
                                )}
                              </span>
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Per-Executive Telegram Bots */}
        <section className="max-w-6xl mx-auto space-y-3">
          <div className="flex items-center gap-2">
            <Send className="h-4 w-4 text-sky-400" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Per-Executive Telegram Bots
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            Assign each executive its own Telegram Bot Token from @BotFather. Point each
            bot&apos;s webhook to{" "}
            <code className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-sky-300">
              /api/telegram/&lt;executiveId&gt;
            </code>{" "}
            to message them directly and receive approval alerts on Telegram.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {state.executives.map((exec) => {
              const draft = telegramDrafts[exec.id] ?? {
                telegramBotToken: exec.telegramBotToken ?? "",
                telegramBotUsername: exec.telegramBotUsername ?? "",
                telegramChatId: exec.telegramChatId ?? "",
              };
              const isSaving = savingTelegramId === exec.id;

              return (
                <div
                  key={exec.id}
                  className="rounded-2xl border border-white/[0.08] bg-[#0b0e16] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[10px] font-bold"
                        style={{
                          backgroundColor: `${exec.avatarColor}20`,
                          border: `1px solid ${exec.avatarColor}50`,
                          color: exec.avatarColor,
                        }}
                      >
                        {exec.role}
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-zinc-100">
                          {exec.name} ({exec.role})
                        </div>
                        <div className="font-mono text-[10px] text-zinc-500">
                          Webhook: /api/telegram/{exec.id}
                        </div>
                      </div>
                    </div>
                    {exec.telegramBotToken ? (
                      <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-300">
                        Bot Configured
                      </span>
                    ) : (
                      <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-zinc-500">
                        Not Set
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="password"
                      placeholder="Bot Token (123456:ABC...)"
                      value={draft.telegramBotToken}
                      onChange={(e) =>
                        setTelegramDrafts((prev) => ({
                          ...prev,
                          [exec.id]: { ...draft, telegramBotToken: e.target.value },
                        }))
                      }
                      className="rounded-lg border border-white/10 bg-[#07090e] px-2.5 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-sky-500/50 focus:outline-none"
                    />
                    <input
                      type="text"
                      placeholder="@bot_username"
                      value={draft.telegramBotUsername}
                      onChange={(e) =>
                        setTelegramDrafts((prev) => ({
                          ...prev,
                          [exec.id]: { ...draft, telegramBotUsername: e.target.value },
                        }))
                      }
                      className="rounded-lg border border-white/10 bg-[#07090e] px-2.5 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-sky-500/50 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Founder Chat ID (auto-filled on first message)"
                      value={draft.telegramChatId}
                      onChange={(e) =>
                        setTelegramDrafts((prev) => ({
                          ...prev,
                          [exec.id]: { ...draft, telegramChatId: e.target.value },
                        }))
                      }
                      className="flex-1 rounded-lg border border-white/10 bg-[#07090e] px-2.5 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-sky-500/50 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={async () => {
                        setSavingTelegramId(exec.id);
                        try {
                          await onUpdateExecutiveTelegram(exec.id, draft);
                        } finally {
                          setSavingTelegramId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500/90 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-400 transition-colors disabled:opacity-50"
                    >
                      {isSaving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      Save
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
