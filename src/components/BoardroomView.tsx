"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Send,
  Sparkles,
  Users,
  PlugZap,
  Settings as SettingsIcon,
  Loader2,
  Bot,
  Crown,
  AtSign,
  ArrowRight,
  ImagePlus,
  X,
} from "lucide-react";
import type { BoardAttachment, BoardState, Executive } from "@/lib/types";
import { ProposalCard } from "./ProposalCard";
import { PlatformBadge } from "./ui/PlatformBadge";

interface BoardroomViewProps {
  state: BoardState;
  activeChannel: string; // "boardroom" or `exec-${id}`
  focusedExecutive?: Executive;
  onSendCommand: (
    message: string,
    targetExecutiveId?: string,
    channel?: string,
    attachments?: BoardAttachment[]
  ) => Promise<void>;
  onDecideProposal: (
    proposalId: string,
    decision: "approve" | "reject",
    editedPayload?: Record<string, unknown>
  ) => Promise<void>;
  onNavigateTab: (tab: "boardroom" | "queue" | "connections" | "settings") => void;
}

const QUICK_PROMPTS = [
  "Morning briefing across all departments",
  "Plan Instagram & YouTube launch campaign",
  "Audit Q1 ad budget & burn rate",
  "Sync engineering & ops priorities on Slack",
];

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function BoardroomView({
  state,
  activeChannel,
  focusedExecutive,
  onSendCommand,
  onDecideProposal,
  onNavigateTab,
}: BoardroomViewProps) {
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<BoardAttachment[]>([]);
  const [targetExecId, setTargetExecId] = useState<string>(
    focusedExecutive ? focusedExecutive.id : "board"
  );
  const [sending, setSending] = useState(false);
  const feedEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync target executive when switching between Boardroom and 1-on-1 channels
  useEffect(() => {
    if (focusedExecutive) {
      setTargetExecId(focusedExecutive.id);
    } else {
      setTargetExecId("board");
    }
  }, [focusedExecutive]);

  const channelMessages = state.messages.filter(
    (m) => m.channel === activeChannel
  );

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [channelMessages.length, activeChannel]);

  const connectedCount = state.connections.filter((c) => c.connected).length;
  const isLiveAI = state.settings.hasGeminiKey;
  const isLiveComposio = state.settings.hasComposioKey;

  const execById = new Map(state.executives.map((e) => [e.id, e]));
  const proposalById = new Map(state.proposals.map((p) => [p.id, p]));

  const readFilesAsAttachments = async (files: FileList | File[]) => {
    const arr = Array.from(files).filter((f) => f.type.startsWith("image/")).slice(0, 4);
    const loaded = await Promise.all(
      arr.map(
        (file) =>
          new Promise<BoardAttachment>((resolve) => {
            const reader = new FileReader();
            reader.onload = () =>
              resolve({
                name: file.name || "sample.png",
                mimeType: file.type || "image/png",
                dataUrl: String(reader.result ?? ""),
              });
            reader.readAsDataURL(file);
          })
      )
    );
    setAttachments((prev) => [...prev, ...loaded.filter((a) => a.dataUrl)].slice(0, 4));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if ((!trimmed && attachments.length === 0) || sending) return;

    const currentAttachments = [...attachments];
    setSending(true);
    setInput("");
    setAttachments([]);
    try {
      await onSendCommand(
        trimmed || "Analyze the attached sample image(s), find suppliers, and estimate pricing.",
        targetExecId === "board" ? undefined : targetExecId,
        activeChannel,
        currentAttachments
      );
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Top Status Bar */}
      <header className="shrink-0 border-b border-white/[0.07] bg-[#090c14]/90 backdrop-blur-md px-5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {focusedExecutive ? (
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white shadow-inner"
                style={{
                  backgroundColor: `${focusedExecutive.avatarColor}28`,
                  border: `1px solid ${focusedExecutive.avatarColor}60`,
                  color: focusedExecutive.avatarColor,
                }}
              >
                {focusedExecutive.role}
              </div>
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
                <Crown className="h-4 w-4" />
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-semibold text-zinc-100 truncate">
                  {focusedExecutive
                    ? `${focusedExecutive.name} · ${focusedExecutive.title}`
                    : "Executive Boardroom"}
                </h1>
                {focusedExecutive && (
                  <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-zinc-300 border border-white/[0.08]">
                    1-on-1 Direct Channel
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400 truncate">
                {focusedExecutive
                  ? focusedExecutive.description
                  : `Full C-Suite command center · ${state.executives.length} executives standing by`}
              </p>
            </div>
          </div>

          {/* Live / Demo Telemetry Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden sm:flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[11px] text-zinc-300">
              <Users className="h-3 w-3 text-indigo-400" />
              <span>{state.executives.length} Execs</span>
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab("connections")}
              className="flex items-center gap-1.5 rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/[0.07] transition-colors"
            >
              <PlugZap className="h-3 w-3 text-emerald-400" />
              <span>
                {connectedCount}/{state.connections.length} Connected
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab("settings")}
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                isLiveAI && isLiveComposio
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/15"
              }`}
              title="Configure Gemini & Composio API keys in Settings"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isLiveAI && isLiveComposio
                    ? "bg-emerald-400 animate-pulse"
                    : "bg-amber-400"
                }`}
              />
              <span>
                {isLiveAI ? "Gemini Live" : "Gemini: Key Needed"} ·{" "}
                {isLiveComposio ? "Composio Live" : "Composio: Key Needed"}
              </span>
              <SettingsIcon className="h-3 w-3 opacity-75" />
            </button>
          </div>
        </div>

        {/* Focused exec allowed platforms strip */}
        {focusedExecutive && (
          <div className="mt-2.5 pt-2.5 border-t border-white/[0.05] flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-zinc-500 mr-1">
              Authorized Platforms:
            </span>
            {focusedExecutive.allowedPlatforms.length > 0 ? (
              focusedExecutive.allowedPlatforms.map((pid) => (
                <PlatformBadge key={pid} platform={pid} size="sm" />
              ))
            ) : (
              <span className="text-[11px] text-zinc-500 italic">
                None assigned — configure in Connections
              </span>
            )}
          </div>
        )}
      </header>

      {/* Message Feed */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
        {channelMessages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center max-w-md mx-auto py-12">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/10 border border-indigo-500/25 text-indigo-400 mb-4">
              <Bot className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-semibold text-zinc-200">
              {focusedExecutive
                ? `Start a 1-on-1 briefing with ${focusedExecutive.name}`
                : "Your AI C-Suite is Ready"}
            </h3>
            <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">
              {focusedExecutive
                ? `Ask ${focusedExecutive.role} for strategic analysis, or instruct them to draft an action on their authorized platforms.`
                : "Issue a directive below. Your CEO will coordinate across CFO, CMO, COO, and CTO—and any external action will wait for your approval."}
            </p>
          </div>
        ) : (
          channelMessages.map((msg) => {
            if (msg.senderType === "founder") {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-2xl rounded-2xl rounded-tr-sm border border-indigo-500/30 bg-indigo-600/15 px-4 py-3 text-sm text-zinc-100 shadow-sm">
                    <div className="flex items-center justify-between gap-4 mb-1">
                      <span className="text-[11px] font-semibold text-indigo-300">
                        {state.settings.founderName || "Founder"} · Directive
                      </span>
                      <span className="text-[10px] text-zinc-400">
                        {formatTime(msg.timestamp)}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap leading-relaxed text-[13px]">
                      {msg.content}
                    </p>
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {msg.attachments.map((att, idx) => (
                          <img
                            key={`${msg.id}_att_${idx}`}
                            src={att.dataUrl}
                            alt={att.name}
                            className="h-28 w-28 rounded-lg object-cover border border-white/15"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            }

            if (msg.senderType === "system") {
              return (
                <div key={msg.id} className="flex justify-center">
                  <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3.5 py-1 text-[11px] text-zinc-400">
                    <Sparkles className="h-3 w-3 text-indigo-400" />
                    <span>{msg.content}</span>
                  </div>
                </div>
              );
            }

            // Executive message
            const exec = msg.executiveId
              ? execById.get(msg.executiveId)
              : undefined;
            const accent = exec?.avatarColor ?? "#6366f1";
            const attachedProposals = (msg.proposalIds ?? [])
              .map((pid) => proposalById.get(pid))
              .filter((p): p is NonNullable<typeof p> => Boolean(p));

            return (
              <div key={msg.id} className="flex items-start gap-3 max-w-4xl">
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[10px] font-bold mt-0.5"
                  style={{
                    backgroundColor: `${accent}20`,
                    border: `1px solid ${accent}50`,
                    color: accent,
                  }}
                >
                  {msg.executiveRole ?? exec?.role ?? "EXEC"}
                </div>

                <div className="flex-1 min-w-0 space-y-2.5">
                  <div className="rounded-2xl rounded-tl-sm border border-white/[0.08] bg-[#0c101a] px-4 py-3">
                    <div className="flex items-center justify-between gap-3 mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-zinc-100">
                          {msg.executiveName ?? exec?.name ?? "Executive"}
                        </span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor: `${accent}18`,
                            color: accent,
                          }}
                        >
                          {msg.executiveRole ?? exec?.role}
                        </span>
                      </div>
                      <span className="text-[10px] text-zinc-500">
                        {formatTime(msg.timestamp)}
                      </span>
                    </div>
                    <div className="text-[13px] text-zinc-200 whitespace-pre-wrap leading-relaxed">
                      {msg.content}
                    </div>
                  </div>

                  {/* Inline Proposal Cards */}
                  {attachedProposals.length > 0 && (
                    <div className="space-y-2.5 pl-1">
                      {attachedProposals.map((proposal) => (
                        <ProposalCard
                          key={proposal.id}
                          proposal={proposal}
                          executive={execById.get(proposal.executiveId)}
                          compact
                          onDecide={onDecideProposal}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {sending && (
          <div className="flex items-center gap-2.5 text-xs text-zinc-400 pl-2">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
            <span>
              {targetExecId === "board"
                ? "CEO is coordinating with the executive team..."
                : `${execById.get(targetExecId)?.role ?? "Executive"} is formulating a response...`}
            </span>
          </div>
        )}
        <div ref={feedEndRef} />
      </div>

      {/* Bottom Command Bar */}
      <div className="shrink-0 border-t border-white/[0.07] bg-[#090c14]/95 px-4 sm:px-6 py-3.5 space-y-2.5">
        {/* Quick Prompt Chips */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <span className="text-[11px] text-zinc-500 shrink-0">Quick:</span>
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={sending}
              onClick={() => setInput(prompt)}
              className="shrink-0 inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/[0.08] hover:text-white transition-colors disabled:opacity-50"
            >
              <span>{prompt}</span>
              <ArrowRight className="h-2.5 w-2.5 text-zinc-500" />
            </button>
          ))}
        </div>

        {attachments.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {attachments.map((att, idx) => (
              <div
                key={`${att.name}_${idx}`}
                className="relative group rounded-lg border border-white/15 overflow-hidden bg-[#07090e]"
              >
                <img
                  src={att.dataUrl}
                  alt={att.name}
                  className="h-14 w-14 object-cover"
                />
                <button
                  type="button"
                  onClick={() =>
                    setAttachments((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="absolute top-0.5 right-0.5 rounded-full bg-black/75 p-0.5 text-zinc-200 hover:bg-rose-500"
                  aria-label="Remove image"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5 rounded-xl border border-white/10 bg-[#07090e] p-2 focus-within:border-indigo-500/50 transition-colors"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) {
                void readFilesAsAttachments(e.target.files);
                e.target.value = "";
              }
            }}
          />

          {/* @mention Target Selector */}
          <div className="flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1.5 shrink-0">
            <AtSign className="h-3.5 w-3.5 text-indigo-400" />
            <select
              value={targetExecId}
              onChange={(e) => setTargetExecId(e.target.value)}
              disabled={sending}
              className="bg-transparent text-xs font-medium text-zinc-200 focus:outline-none cursor-pointer"
              aria-label="Target executive"
            >
              <option value="board" className="bg-[#0b0e16] text-zinc-100">
                Auto-Route (All Execs)
              </option>
              {state.executives.map((exec) => (
                <option
                  key={exec.id}
                  value={exec.id}
                  className="bg-[#0b0e16] text-zinc-100"
                >
                  {exec.role} — {exec.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={sending}
            onClick={() => fileInputRef.current?.click()}
            title="Attach sample images"
            className="inline-flex items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] p-2 text-zinc-300 hover:bg-white/[0.08] hover:text-white transition-colors shrink-0 disabled:opacity-50"
          >
            <ImagePlus className="h-4 w-4" />
          </button>

          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={(e) => {
              const items = e.clipboardData?.files;
              if (items && items.length > 0) {
                void readFilesAsAttachments(items);
              }
            }}
            placeholder={
              focusedExecutive
                ? `Message ${focusedExecutive.name} (${focusedExecutive.role})...`
                : "Describe any task or paste sample images—auto-routed by role (Enter to send)"
            }
            rows={1}
            disabled={sending}
            className="flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none max-h-32"
          />

          <button
            type="submit"
            disabled={(!input.trim() && attachments.length === 0) || sending}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-500 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-400 transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
          >
            {sending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
