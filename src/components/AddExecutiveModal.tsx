"use client";

import React, { useState } from "react";
import { X, Sparkles, Loader2, Shield } from "lucide-react";
import type { PlatformId } from "@/lib/types";
import { ALL_PLATFORMS, PLATFORM_META } from "./ui/PlatformBadge";

const AVATAR_COLORS = [
  "#6366f1",
  "#8b5cf6",
  "#ec4899",
  "#10b981",
  "#f59e0b",
  "#06b6d4",
  "#ef4444",
  "#3b82f6",
];

interface AddExecutiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (input: {
    role: string;
    title: string;
    name: string;
    description: string;
    systemPrompt: string;
    allowedPlatforms: PlatformId[];
    avatarColor: string;
  }) => Promise<void>;
}

export function AddExecutiveModal({
  isOpen,
  onClose,
  onCreate,
}: AddExecutiveModalProps) {
  const [role, setRole] = useState("");
  const [title, setTitle] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [avatarColor, setAvatarColor] = useState(AVATAR_COLORS[1]);
  const [allowedPlatforms, setAllowedPlatforms] = useState<PlatformId[]>([
    "slack",
    "notion",
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const togglePlatform = (pid: PlatformId) => {
    setAllowedPlatforms((prev) =>
      prev.includes(pid) ? prev.filter((p) => p !== pid) : [...prev, pid]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!role.trim() || !title.trim() || !name.trim()) {
      setError("Role, Title, and Name are required.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onCreate({
        role: role.trim().toUpperCase(),
        title: title.trim(),
        name: name.trim(),
        description:
          description.trim() ||
          `Leads ${title.trim()} initiatives and reports directly to the Founder.`,
        systemPrompt:
          systemPrompt.trim() ||
          `You are ${name.trim()}, ${title.trim()} (${role
            .trim()
            .toUpperCase()}). Provide sharp, executive-level recommendations and propose concrete platform actions when appropriate.`,
        allowedPlatforms,
        avatarColor,
      });
      setRole("");
      setTitle("");
      setName("");
      setDescription("");
      setSystemPrompt("");
      setAllowedPlatforms(["slack", "notion"]);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create executive.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl rounded-2xl border border-white/10 bg-[#0b0e16] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.07] bg-white/[0.02]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Appoint New Executive
              </h2>
              <p className="text-xs text-zinc-400">
                Add a specialized AI executive to your C-Suite board.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Role Acronym *
              </label>
              <input
                type="text"
                placeholder="e.g. CLO, CRO"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#07090e] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Full Title *
              </label>
              <input
                type="text"
                placeholder="e.g. Head of Legal & Compliance"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#07090e] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Executive Name *
              </label>
              <input
                type="text"
                placeholder="e.g. Claire Vance"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#07090e] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Badge Color
              </label>
              <div className="flex items-center gap-2 h-[38px]">
                {AVATAR_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setAvatarColor(hex)}
                    className={`h-6 w-6 rounded-full transition-transform ${
                      avatarColor === hex
                        ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#0b0e16]"
                        : "opacity-70 hover:opacity-100"
                    }`}
                    style={{ backgroundColor: hex }}
                    aria-label={`Select color ${hex}`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Mandate / Description
            </label>
            <input
              type="text"
              placeholder="What domain does this executive own?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#07090e] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              System Persona Prompt
            </label>
            <textarea
              rows={3}
              placeholder="Define tone, decision criteria, and priorities..."
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#07090e] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none resize-none"
            />
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-300 mb-2">
              <Shield className="h-3.5 w-3.5 text-indigo-400" />
              Initial Composio Platform Permissions
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {ALL_PLATFORMS.map((pid) => {
                const meta = PLATFORM_META[pid];
                const Icon = meta.Icon;
                const checked = allowedPlatforms.includes(pid);
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => togglePlatform(pid)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-all ${
                      checked
                        ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-200"
                        : "border-white/[0.07] bg-white/[0.02] text-zinc-400 hover:bg-white/[0.05]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-white/[0.07]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/10 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-white/[0.05] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-400 transition-colors disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Appoint to Board
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
