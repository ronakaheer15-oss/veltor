"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Crown,
  MessageSquare,
  ShieldCheck,
  PlugZap,
  Settings,
  Plus,
  Menu,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Clock,
  Database,
  FlaskConical,
} from "lucide-react";
import type { BoardAttachment, BoardState, IdeaSimulation, PlatformId } from "@/lib/types";
import { BoardroomView } from "./BoardroomView";
import { DecisionQueueView } from "./DecisionQueueView";
import { ConnectionsView } from "./ConnectionsView";
import { SettingsView } from "./SettingsView";
import { SchedulesView } from "./SchedulesView";
import { MemoryAuditView } from "./MemoryAuditView";
import { IdeationLabView } from "./IdeationLabView";
import { AddExecutiveModal } from "./AddExecutiveModal";

type ActiveTab =
  | "boardroom"
  | "queue"
  | "ideas"
  | "schedules"
  | "memory"
  | "connections"
  | "settings";

interface Toast {
  id: string;
  type: "success" | "error";
  message: string;
}

export default function BoardroomApp() {
  const [state, setState] = useState<BoardState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>("boardroom");
  const [activeChannel, setActiveChannel] = useState<string>("boardroom");
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const pushToast = useCallback(
    (type: "success" | "error", message: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, type, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    []
  );

  const fetchBoard = useCallback(async (silent = false) => {
    try {
      const res = await fetch("/api/board", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`Failed to load board state (${res.status})`);
      }
      const data = (await res.json()) as BoardState;
      setState(data);
      setError(null);
    } catch (err) {
      if (!silent) {
        setError(
          err instanceof Error ? err.message : "Failed to connect to boardroom."
        );
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchBoard(false);
    const interval = setInterval(() => {
      void fetchBoard(true);
    }, 15000);
    const onFocus = () => void fetchBoard(true);
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [fetchBoard]);

  const handleSendCommand = async (
    message: string,
    targetExecutiveId?: string,
    channel = "boardroom",
    attachments: BoardAttachment[] = []
  ) => {
    try {
      const res = await fetch("/api/board/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, targetExecutiveId, channel, attachments }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to send command.");
      }
      if (data.state) {
        setState(data.state);
      } else {
        await fetchBoard(true);
      }
    } catch (err) {
      pushToast(
        "error",
        err instanceof Error ? err.message : "Failed to send command."
      );
    }
  };

  const handleDecideProposal = async (
    proposalId: string,
    decision: "approve" | "reject",
    editedPayload?: Record<string, unknown>
  ) => {
    try {
      const res = await fetch(`/api/proposals/${proposalId}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, editedPayload }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to process decision.");
      }
      if (data.state) {
        setState(data.state);
      } else {
        await fetchBoard(true);
      }
      pushToast(
        "success",
        decision === "approve"
          ? "Proposal approved & executed."
          : "Proposal rejected."
      );
    } catch (err) {
      pushToast(
        "error",
        err instanceof Error ? err.message : "Decision failed."
      );
    }
  };

  const handleCreateExecutive = async (input: {
    role: string;
    title: string;
    name: string;
    description: string;
    systemPrompt: string;
    allowedPlatforms: PlatformId[];
    avatarColor: string;
  }) => {
    const res = await fetch("/api/executives", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to appoint executive.");
    }
    if (data.state) {
      setState(data.state);
    } else {
      await fetchBoard(true);
    }
    pushToast("success", `${input.role} (${input.name}) appointed to the board.`);
  };

  const handleToggleExecPlatform = async (
    executiveId: string,
    platformId: PlatformId,
    enabled: boolean
  ) => {
    if (!state) return;
    const exec = state.executives.find((e) => e.id === executiveId);
    if (!exec) return;

    const nextPlatforms = enabled
      ? Array.from(new Set([...exec.allowedPlatforms, platformId]))
      : exec.allowedPlatforms.filter((p) => p !== platformId);

    try {
      const res = await fetch(`/api/executives/${executiveId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ allowedPlatforms: nextPlatforms }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update permissions.");
      }
      if (data.state) {
        setState(data.state);
      } else {
        await fetchBoard(true);
      }
    } catch (err) {
      pushToast(
        "error",
        err instanceof Error ? err.message : "Failed to update permissions."
      );
    }
  };

  const handleUpdateExecutiveTelegram = async (
    executiveId: string,
    telegram: {
      telegramBotToken: string;
      telegramBotUsername: string;
      telegramChatId: string;
    }
  ) => {
    try {
      const res = await fetch(`/api/executives/${executiveId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(telegram),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save Telegram bot settings.");
      }
      if (data.state) {
        setState(data.state);
      } else {
        await fetchBoard(true);
      }
      pushToast("success", "Telegram bot settings saved.");
    } catch (err) {
      pushToast(
        "error",
        err instanceof Error ? err.message : "Failed to save Telegram settings."
      );
    }
  };

  const handleConnectionAction = async (
    platformId: PlatformId,
    action: "connect" | "disconnect" | "sync"
  ) => {
    try {
      const res = await fetch("/api/connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platformId, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Failed to ${action} platform.`);
      }
      if (data.redirectUrl) {
        window.open(data.redirectUrl, "_blank", "noopener,noreferrer");
        pushToast("success", "Opened Composio OAuth window.");
      } else {
        pushToast(
          "success",
          action === "connect"
            ? "Platform connected."
            : action === "disconnect"
            ? "Platform disconnected."
            : "Platform synced."
        );
      }
      if (data.state) {
        setState(data.state);
      } else {
        await fetchBoard(true);
      }
    } catch (err) {
      pushToast(
        "error",
        err instanceof Error ? err.message : "Connection error."
      );
    }
  };

  const handleSaveSettings = async (payload: {
    companyName?: string;
    founderName?: string;
    pipecatServerUrl?: string;
    businessContext?: string;
    llmModel?: string;
    geminiApiKey?: string;
    composioApiKey?: string;
    dailyApiKey?: string;
    sttApiKey?: string;
    ttsApiKey?: string;
  }) => {
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to save settings.");
      }
      if (data.state) {
        setState(data.state);
      } else {
        await fetchBoard(true);
      }
      pushToast("success", "Settings saved.");
    } catch (err) {
      pushToast(
        "error",
        err instanceof Error ? err.message : "Failed to save settings."
      );
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#07090e] text-zinc-300">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-7 w-7 animate-spin text-indigo-400" />
          <p className="text-xs font-medium tracking-wide text-zinc-400">
            Initializing AI Executive Boardroom...
          </p>
        </div>
      </div>
    );
  }

  if (error || !state) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[#07090e] p-6">
        <div className="max-w-md rounded-2xl border border-rose-500/30 bg-[#0b0e16] p-6 text-center space-y-3">
          <AlertCircle className="h-8 w-8 text-rose-400 mx-auto" />
          <h2 className="text-sm font-semibold text-zinc-100">
            Boardroom Unavailable
          </h2>
          <p className="text-xs text-zinc-400">
            {error ?? "Could not load boardroom state."}
          </p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void fetchBoard(false);
            }}
            className="rounded-lg bg-indigo-500 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-400 transition-colors"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  const pendingCount = state.proposals.filter(
    (p) => p.status === "pending"
  ).length;

  const focusedExecutive =
    activeTab === "boardroom" && activeChannel.startsWith("exec-")
      ? state.executives.find((e) => `exec-${e.id}` === activeChannel)
      : undefined;

  const navItems: {
    id: ActiveTab;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: "boardroom", label: "Boardroom", Icon: MessageSquare },
    {
      id: "queue",
      label: "Decision Queue",
      Icon: ShieldCheck,
      badge: pendingCount,
    },
    { id: "ideas", label: "Idea Lab", Icon: FlaskConical },
    { id: "schedules", label: "Schedules", Icon: Clock },
    { id: "memory", label: "Memory & Audit", Icon: Database },
    { id: "connections", label: "Connections", Icon: PlugZap },
    { id: "settings", label: "Settings", Icon: Settings },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#090c14] border-r border-white/[0.07]">
      {/* Brand Header */}
      <div className="p-4 border-b border-white/[0.07]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/20">
              <Crown className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-zinc-100 truncate">
                {state.settings.companyName}
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 border border-indigo-500/30 px-2 py-0.5 text-[10px] font-semibold text-indigo-300 mt-0.5">
                Founder Mode
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.06]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Primary Nav */}
      <nav className="p-3 space-y-1">
        {navItems.map(({ id, label, Icon, badge }) => {
          const isActive =
            activeTab === id &&
            (id !== "boardroom" || activeChannel === "boardroom");
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTab(id);
                if (id === "boardroom") setActiveChannel("boardroom");
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                isActive
                  ? "bg-indigo-500/15 text-indigo-200 border border-indigo-500/30"
                  : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200 border border-transparent"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </span>
              {typeof badge === "number" && badge > 0 && (
                <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-zinc-950">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Executive Team List */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-2 border-t border-white/[0.06]">
        <div className="flex items-center justify-between px-1 pt-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            Executive Team ({state.executives.length})
          </span>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center gap-1 rounded-md bg-white/[0.05] px-2 py-1 text-[10px] font-medium text-zinc-300 hover:bg-indigo-500/20 hover:text-indigo-200 transition-colors"
          >
            <Plus className="h-3 w-3" />
            Add
          </button>
        </div>

        <div className="space-y-1">
          {state.executives.map((exec) => {
            const channelId = `exec-${exec.id}`;
            const isSelected =
              activeTab === "boardroom" && activeChannel === channelId;

            return (
              <button
                key={exec.id}
                type="button"
                onClick={() => {
                  setActiveTab("boardroom");
                  setActiveChannel(channelId);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-all ${
                  isSelected
                    ? "bg-white/[0.08] border border-white/15"
                    : "hover:bg-white/[0.04] border border-transparent"
                }`}
              >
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
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-zinc-200 truncate">
                    {exec.name}
                  </div>
                  <div className="text-[10px] text-zinc-500 truncate">
                    {exec.title}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setAddModalOpen(true)}
          className="w-full mt-2 flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/15 py-2 text-xs font-medium text-zinc-400 hover:border-indigo-500/40 hover:text-indigo-300 hover:bg-indigo-500/5 transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Executive
        </button>
      </div>

      {/* Footer status */}
      <div className="p-3 border-t border-white/[0.07] text-[11px] text-zinc-500 flex items-center justify-between">
        <span>Model: {state.settings.llmModel}</span>
        <span
          className={`h-2 w-2 rounded-full ${
            state.settings.hasGeminiKey ? "bg-emerald-400" : "bg-amber-400"
          }`}
          title={state.settings.hasGeminiKey ? "Gemini Live" : "Demo Mode"}
        />
      </div>
    </div>
  );

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#07090e] text-zinc-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-68 shrink-0 h-full">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 w-72 max-w-[85vw] h-full">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 h-full">
        {/* Mobile Top Bar */}
        <div className="lg:hidden flex items-center justify-between px-4 py-2.5 border-b border-white/[0.07] bg-[#090c14]">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="inline-flex items-center gap-2 text-xs font-medium text-zinc-200"
          >
            <Menu className="h-4 w-4" />
            <span>{state.settings.companyName}</span>
          </button>
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab("queue")}
              className="rounded-full bg-amber-500/20 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300"
            >
              {pendingCount} Pending
            </button>
          )}
        </div>

        <div className="flex-1 min-h-0">
          {activeTab === "boardroom" && (
            <BoardroomView
              state={state}
              activeChannel={activeChannel}
              focusedExecutive={focusedExecutive}
              onSendCommand={handleSendCommand}
              onDecideProposal={handleDecideProposal}
              onNavigateTab={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === "queue" && (
            <DecisionQueueView
              state={state}
              onDecideProposal={handleDecideProposal}
            />
          )}

          {activeTab === "ideas" && (
            <IdeationLabView
              state={state}
              onRefreshState={(next) => setState(next)}
              onToast={pushToast}
              onExecuteIdea={async (idea: IdeaSimulation) => {
                const stepsText = idea.executionRoadmap
                  .map((r) => `- [${r.ownerRole}] ${r.step}: ${r.action}`)
                  .join("\n");
                const directive = `Execute verified idea "${idea.refinedTitle}": ${idea.concept}\n\nRoadmap:\n${stepsText}\n\nQueue the first concrete external actions for my approval.`;
                await handleSendCommand(directive, undefined, "boardroom");
                setActiveChannel("boardroom");
                setActiveTab("boardroom");
                pushToast("success", "Sent verified idea to Boardroom for execution.");
              }}
            />
          )}

          {activeTab === "schedules" && (
            <SchedulesView
              state={state}
              onRefreshState={(next) => setState(next)}
              onToast={pushToast}
            />
          )}

          {activeTab === "memory" && (
            <MemoryAuditView
              state={state}
              onRefreshState={(next) => setState(next)}
              onToast={pushToast}
            />
          )}

          {activeTab === "connections" && (
            <ConnectionsView
              state={state}
              onConnectionAction={handleConnectionAction}
              onToggleExecPlatform={handleToggleExecPlatform}
              onUpdateExecutiveTelegram={handleUpdateExecutiveTelegram}
            />
          )}

          {activeTab === "settings" && (
            <SettingsView
              state={state}
              onSaveSettings={handleSaveSettings}
            />
          )}
        </div>
      </main>

      {/* Add Executive Modal */}
      <AddExecutiveModal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onCreate={handleCreateExecutive}
      />

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium shadow-xl backdrop-blur-md ${
                toast.type === "success"
                  ? "border-emerald-500/30 bg-[#0b1512]/95 text-emerald-200"
                  : "border-rose-500/30 bg-[#170b0e]/95 text-rose-200"
              }`}
            >
              {toast.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
              )}
              <span>{toast.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
