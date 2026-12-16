"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  XCircle,
  Clock,
  Edit3,
  Check,
  X,
  AlertTriangle,
  Loader2,
  Terminal,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Video,
} from "lucide-react";
import type { ApprovalProposal, Executive } from "@/lib/types";
import { PlatformBadge } from "./ui/PlatformBadge";

interface ProposalCardProps {
  proposal: ApprovalProposal;
  executive?: Executive;
  compact?: boolean;
  onDecide: (
    proposalId: string,
    decision: "approve" | "reject",
    editedPayload?: Record<string, unknown>
  ) => Promise<void>;
}

export function ProposalCard({
  proposal,
  executive,
  compact = false,
  onDecide,
}: ProposalCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [payloadText, setPayloadText] = useState(() =>
    JSON.stringify(proposal.payload, null, 2)
  );
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<"approve" | "reject" | null>(
    null
  );
  const [showPayload, setShowPayload] = useState(!compact);
  const [generatingKind, setGeneratingKind] = useState<"image" | "reel" | null>(null);
  const [generatedMedia, setGeneratedMedia] = useState<{
    kind: "image" | "reel";
    dataUrl?: string;
    note: string;
  } | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);

  const handleGenerateMedia = async (kind: "image" | "reel") => {
    const prompt = String(
      proposal.payload?.media_prompt ??
        proposal.payload?.caption ??
        proposal.summary ??
        proposal.title
    );
    setGeneratingKind(kind);
    setMediaError(null);
    try {
      const res = await fetch("/api/media/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, prompt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Media generation failed");
      setGeneratedMedia({ kind, dataUrl: data.dataUrl, note: data.note });
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : "Media generation failed");
    } finally {
      setGeneratingKind(null);
    }
  };

  const isPending = proposal.status === "pending";
  const accentColor = executive?.avatarColor ?? "#6366f1";

  const statusConfig = {
    pending: {
      label: "Pending Approval",
      badgeClass:
        "bg-amber-500/10 text-amber-300 border-amber-500/30",
      Icon: Clock,
    },
    approved: {
      label: "Approved",
      badgeClass:
        "bg-emerald-500/10 text-emerald-300 border-emerald-500/30",
      Icon: CheckCircle2,
    },
    executed: {
      label: "Executed",
      badgeClass:
        "bg-emerald-500/10 text-emerald-300 border-emerald-500/30",
      Icon: CheckCircle2,
    },
    rejected: {
      label: "Rejected",
      badgeClass:
        "bg-rose-500/10 text-rose-300 border-rose-500/30",
      Icon: XCircle,
    },
    failed: {
      label: "Execution Failed",
      badgeClass:
        "bg-red-500/10 text-red-300 border-red-500/30",
      Icon: AlertTriangle,
    },
  }[proposal.status];

  const StatusIcon = statusConfig.Icon;

  const handleApprove = async () => {
    setJsonError(null);
    let parsedPayload: Record<string, unknown> | undefined;

    if (isEditing) {
      try {
        const parsed = JSON.parse(payloadText);
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
          setJsonError("Payload must be a valid JSON object.");
          return;
        }
        parsedPayload = parsed as Record<string, unknown>;
      } catch {
        setJsonError("Invalid JSON syntax. Please fix before approving.");
        return;
      }
    }

    setSubmitting("approve");
    try {
      await onDecide(proposal.id, "approve", parsedPayload);
      setIsEditing(false);
    } finally {
      setSubmitting(null);
    }
  };

  const handleReject = async () => {
    setSubmitting("reject");
    try {
      await onDecide(proposal.id, "reject");
      setIsEditing(false);
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <div
      className={`rounded-xl border transition-all ${
        isPending
          ? "border-amber-500/25 bg-[#0d111a]/95 shadow-[0_0_24px_-12px_rgba(245,158,11,0.25)]"
          : "border-white/[0.08] bg-[#0b0e16]/90"
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-3.5 pb-2.5 border-b border-white/[0.06]">
        <div className="flex flex-wrap items-center gap-2">
          {/* Executive badge */}
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold border"
            style={{
              backgroundColor: `${accentColor}18`,
              borderColor: `${accentColor}40`,
              color: "#f4f4f5",
            }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: accentColor }}
            />
            <span>{proposal.executiveRole}</span>
            <span className="text-zinc-400 font-normal">
              · {proposal.executiveName}
            </span>
          </span>

          <PlatformBadge platform={proposal.platform} />

          <span className="inline-flex items-center gap-1 rounded-md bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] text-zinc-400 border border-white/[0.06]">
            <Terminal className="h-3 w-3 text-zinc-500" />
            {proposal.actionName}
          </span>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusConfig.badgeClass}`}
        >
          <StatusIcon className="h-3 w-3" />
          {statusConfig.label}
        </span>
      </div>

      {/* Body */}
      <div className="px-4 py-3 space-y-2.5">
        <div>
          <h4 className="text-sm font-semibold text-zinc-100">
            {proposal.title}
          </h4>
          {proposal.summary && (
            <p className="mt-0.5 text-xs text-zinc-400 leading-relaxed">
              {proposal.summary}
            </p>
          )}
        </div>

        {proposal.reasoning && (
          <div className="rounded-lg bg-white/[0.025] border border-white/[0.05] px-3 py-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
              Executive Reasoning
            </span>
            <p className="mt-0.5 text-xs text-zinc-300 leading-relaxed">
              {proposal.reasoning}
            </p>
          </div>
        )}

        {(proposal.platform === "instagram" || proposal.platform === "youtube") && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={generatingKind !== null}
                onClick={() => handleGenerateMedia("image")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-medium text-indigo-300 hover:bg-indigo-500/20 disabled:opacity-50"
              >
                {generatingKind === "image" ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Sparkles className="h-3 w-3" />
                )}
                Generate AI Image (Gemini)
              </button>
              <button
                type="button"
                disabled={generatingKind !== null}
                onClick={() => handleGenerateMedia("reel")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-pink-500/30 bg-pink-500/10 px-2.5 py-1 text-[11px] font-medium text-pink-300 hover:bg-pink-500/20 disabled:opacity-50"
              >
                {generatingKind === "reel" ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Video className="h-3 w-3" />
                )}
                Generate AI Reel 9:16 (Veo)
              </button>
            </div>
            {mediaError && <p className="text-[11px] text-rose-400">{mediaError}</p>}
            {generatedMedia?.dataUrl && (
              <div className="rounded-xl border border-white/10 bg-[#07090e] p-2 space-y-1.5">
                {generatedMedia.kind === "image" ? (
                  <img
                    src={generatedMedia.dataUrl}
                    alt="Generated AI post"
                    className="max-h-56 rounded-lg object-contain"
                  />
                ) : (
                  <video
                    src={generatedMedia.dataUrl}
                    controls
                    className="max-h-64 rounded-lg"
                  />
                )}
                <div className="text-[10px] text-emerald-300">{generatedMedia.note}</div>
              </div>
            )}
          </div>
        )}

        {/* Payload toggle + editor */}
        <div>
          <button
            type="button"
            onClick={() => setShowPayload((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-400 hover:text-zinc-200 transition-colors"
          >
            {showPayload ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
            <span>{isEditing ? "Editing Action Payload (JSON)" : "Action Payload"}</span>
          </button>

          {showPayload && (
            <div className="mt-2">
              {isEditing ? (
                <div className="space-y-1.5">
                  <textarea
                    value={payloadText}
                    onChange={(e) => {
                      setPayloadText(e.target.value);
                      setJsonError(null);
                    }}
                    rows={Math.min(12, Math.max(5, payloadText.split("\n").length + 1))}
                    spellCheck={false}
                    className="w-full rounded-lg border border-indigo-500/40 bg-[#06080d] p-3 font-mono text-xs text-indigo-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                  {jsonError && (
                    <p className="text-xs text-rose-400 flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {jsonError}
                    </p>
                  )}
                </div>
              ) : (
                <pre className="overflow-x-auto rounded-lg border border-white/[0.06] bg-[#06080d] p-3 font-mono text-[11px] text-zinc-300 leading-relaxed">
                  {JSON.stringify(proposal.payload, null, 2)}
                </pre>
              )}
            </div>
          )}
        </div>

        {/* Execution result */}
        {proposal.executionResult && (
          <div
            className={`rounded-lg border px-3 py-2 text-xs ${
              proposal.status === "failed"
                ? "border-rose-500/25 bg-rose-500/5 text-rose-200"
                : "border-emerald-500/20 bg-emerald-500/5 text-emerald-200"
            }`}
          >
            <span className="font-semibold">Execution Output: </span>
            <span className="text-zinc-300">{proposal.executionResult}</span>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      {isPending && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-white/[0.02] border-t border-white/[0.06] rounded-b-xl">
          <div className="flex items-center gap-2">
            {!isEditing ? (
              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => {
                  setPayloadText(JSON.stringify(proposal.payload, null, 2));
                  setIsEditing(true);
                  setShowPayload(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/[0.08] hover:text-white transition-colors disabled:opacity-50"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Payload
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => {
                  setIsEditing(false);
                  setJsonError(null);
                  setPayloadText(JSON.stringify(proposal.payload, null, 2));
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200 transition-colors"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitting !== null}
              onClick={handleReject}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition-colors disabled:opacity-50"
            >
              {submitting === "reject" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <X className="h-3.5 w-3.5" />
              )}
              Reject
            </button>

            <button
              type="button"
              disabled={submitting !== null}
              onClick={handleApprove}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors shadow-sm shadow-emerald-500/20 disabled:opacity-50"
            >
              {submitting === "approve" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              Approve &amp; Execute
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
