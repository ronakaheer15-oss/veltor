"use client";

import React, { useEffect, useState } from "react";
import {
  Settings as SettingsIcon,
  Key,
  Building2,
  Cpu,
  Save,
  CheckCircle2,
  Loader2,
  Eye,
  EyeOff,
} from "lucide-react";
import type { BoardState } from "@/lib/types";

interface SettingsViewProps {
  state: BoardState;
  onSaveSettings: (payload: {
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
  }) => Promise<void>;
}

const GEMINI_MODELS = [
  {
    id: "gemini-2.5-flash",
    label: "Gemini 2.5 Flash (Fast, Low Latency)",
  },
  {
    id: "gemini-2.5-pro",
    label: "Gemini 2.5 Pro (Deep Strategic Reasoning)",
  },
];

export function SettingsView({ state, onSaveSettings }: SettingsViewProps) {
  const [companyName, setCompanyName] = useState(state.settings.companyName);
  const [founderName, setFounderName] = useState(state.settings.founderName);
  const [pipecatServerUrl, setPipecatServerUrl] = useState(state.settings.pipecatServerUrl ?? "");
  const [businessContext, setBusinessContext] = useState(state.settings.businessContext ?? "");
  const [llmModel, setLlmModel] = useState(state.settings.llmModel);
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [composioApiKey, setComposioApiKey] = useState("");
  const [dailyApiKey, setDailyApiKey] = useState("");
  const [sttApiKey, setSttApiKey] = useState("");
  const [ttsApiKey, setTtsApiKey] = useState("");
  const [showGemini, setShowGemini] = useState(false);
  const [showComposio, setShowComposio] = useState(false);
  const [showDaily, setShowDaily] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    setCompanyName(state.settings.companyName);
  }, [state.settings.companyName]);

  useEffect(() => {
    setFounderName(state.settings.founderName);
  }, [state.settings.founderName]);

  useEffect(() => {
    setPipecatServerUrl(state.settings.pipecatServerUrl ?? "");
  }, [state.settings.pipecatServerUrl]);

  useEffect(() => {
    setBusinessContext(state.settings.businessContext ?? "");
  }, [state.settings.businessContext]);

  useEffect(() => {
    setLlmModel(state.settings.llmModel);
  }, [state.settings.llmModel]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedBanner(false);
    try {
      await onSaveSettings({
        companyName: companyName.trim() || undefined,
        founderName: founderName.trim() || undefined,
        pipecatServerUrl: pipecatServerUrl.trim(),
        businessContext: businessContext.trim(),
        llmModel,
        geminiApiKey: geminiApiKey.trim() || undefined,
        composioApiKey: composioApiKey.trim() || undefined,
        dailyApiKey: dailyApiKey.trim() || undefined,
        sttApiKey: sttApiKey.trim() || undefined,
        ttsApiKey: ttsApiKey.trim() || undefined,
      });
      setGeminiApiKey("");
      setComposioApiKey("");
      setDailyApiKey("");
      setSttApiKey("");
      setTtsApiKey("");
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 3500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <header className="shrink-0 border-b border-white/[0.07] bg-[#090c14]/90 px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
            <SettingsIcon className="h-4.5 w-4.5" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-zinc-100">
              Boardroom Settings &amp; API Keys
            </h1>
            <p className="text-xs text-zinc-400">
              Configure your organization identity, Gemini LLM model, and
              live API credentials.
            </p>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-6">
        <form
          onSubmit={handleSubmit}
          className="max-w-2xl mx-auto space-y-6"
        >
          {savedBanner && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Settings saved and persisted to environment.</span>
            </div>
          )}

          {/* Organization */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0b0e16] p-5 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              <Building2 className="h-3.5 w-3.5 text-indigo-400" />
              <span>Organization &amp; Founder Identity</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Company Name
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Acme Ventures"
                  className="w-full rounded-lg border border-white/10 bg-[#07090e] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Founder Name
                </label>
                <input
                  type="text"
                  value={founderName}
                  onChange={(e) => setFounderName(e.target.value)}
                  placeholder="Founder"
                  className="w-full rounded-lg border border-white/10 bg-[#07090e] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Pipecat Server URL (Free WebRTC Voice Calls)
                </label>
                <input
                  type="url"
                  value={pipecatServerUrl}
                  onChange={(e) => setPipecatServerUrl(e.target.value)}
                  placeholder="https://your-pipecat.onrender.com"
                  className="w-full rounded-lg border border-white/10 bg-[#07090e] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Business Context &amp; Current Focus (Shared with All Executives)
              </label>
              <textarea
                rows={4}
                value={businessContext}
                onChange={(e) => setBusinessContext(e.target.value)}
                placeholder="e.g. We sell Instagram-trending clothing online & offline. Currently searching for suppliers in China for samples, MOQ, pricing, and import..."
                className="w-full rounded-lg border border-white/10 bg-[#07090e] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none leading-relaxed"
              />
              <p className="mt-1 text-[11px] text-zinc-500">
                Every executive (CEO, CFO, CMO, COO, CTO) automatically reads this context on every web and Telegram command.
              </p>
            </div>
          </section>

          {/* AI Model */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0b0e16] p-5 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              <Cpu className="h-3.5 w-3.5 text-indigo-400" />
              <span>Executive Intelligence Model</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Gemini Model
              </label>
              <select
                value={llmModel}
                onChange={(e) => setLlmModel(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#07090e] px-3 py-2.5 text-sm text-zinc-100 focus:border-indigo-500/50 focus:outline-none"
              >
                {GEMINI_MODELS.map((m) => (
                  <option
                    key={m.id}
                    value={m.id}
                    className="bg-[#0b0e16] text-zinc-100"
                  >
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* API Keys */}
          <section className="rounded-2xl border border-white/[0.08] bg-[#0b0e16] p-5 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              <Key className="h-3.5 w-3.5 text-indigo-400" />
              <span>API Credentials (.env.local)</span>
            </div>

            {/* GEMINI_API_KEY */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-zinc-300">
                  GEMINI_API_KEY
                </label>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                    state.settings.hasGeminiKey
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "border-amber-500/30 bg-amber-500/10 text-amber-300"
                  }`}
                >
                  {state.settings.hasGeminiKey
                    ? "Configured (Live AI)"
                    : "Not Set"}
                </span>
              </div>
              <div className="relative">
                <input
                  type={showGemini ? "text" : "password"}
                  value={geminiApiKey}
                  onChange={(e) => setGeminiApiKey(e.target.value)}
                  placeholder={
                    state.settings.hasGeminiKey
                      ? "•••••••••••••••••••••••• (enter new key to replace)"
                      : "AIzaSy..."
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#07090e] pl-3 pr-10 py-2 text-sm font-mono text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowGemini((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                >
                  {showGemini ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {/* COMPOSIO_API_KEY */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-zinc-300">
                  COMPOSIO_API_KEY
                </label>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                    state.settings.hasComposioKey
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "border-amber-500/30 bg-amber-500/10 text-amber-300"
                  }`}
                >
                  {state.settings.hasComposioKey
                    ? "Configured (Live Tools)"
                    : "Not Set"}
                </span>
              </div>
              <div className="relative">
                <input
                  type={showComposio ? "text" : "password"}
                  value={composioApiKey}
                  onChange={(e) => setComposioApiKey(e.target.value)}
                  placeholder={
                    state.settings.hasComposioKey
                      ? "•••••••••••••••••••••••• (enter new key to replace)"
                      : "ak_..."
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#07090e] pl-3 pr-10 py-2 text-sm font-mono text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowComposio((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                >
                  {showComposio ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Pipecat WebRTC + STT + TTS */}
            <div className="space-y-3 pt-2 border-t border-white/[0.06]">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-zinc-300">
                  Pipecat Voice Keys (Daily WebRTC + STT + TTS)
                </label>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                    state.settings.hasDailyKey &&
                    state.settings.hasSttKey &&
                    state.settings.hasTtsKey
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "border-zinc-700 bg-zinc-800 text-zinc-400"
                  }`}
                >
                  {state.settings.hasDailyKey &&
                  state.settings.hasSttKey &&
                  state.settings.hasTtsKey
                    ? "Configured (Free WebRTC Ready)"
                    : "Optional"}
                </span>
              </div>

              <div className="relative">
                <input
                  type={showDaily ? "text" : "password"}
                  value={dailyApiKey}
                  onChange={(e) => setDailyApiKey(e.target.value)}
                  placeholder={
                    state.settings.hasDailyKey
                      ? "DAILY_API_KEY: •••••••••••• (replace)"
                      : "DAILY_API_KEY (from dashboard.daily.co)"
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#07090e] pl-3 pr-10 py-2 text-xs font-mono text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowDaily((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                >
                  {showDaily ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="password"
                  value={sttApiKey}
                  onChange={(e) => setSttApiKey(e.target.value)}
                  placeholder={
                    state.settings.hasSttKey
                      ? "STT_API_KEY: •••••••• (replace)"
                      : "STT_API_KEY (e.g. Deepgram)"
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#07090e] px-3 py-2 text-xs font-mono text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
                />
                <input
                  type="password"
                  value={ttsApiKey}
                  onChange={(e) => setTtsApiKey(e.target.value)}
                  placeholder={
                    state.settings.hasTtsKey
                      ? "TTS_API_KEY: •••••••• (replace)"
                      : "TTS_API_KEY (e.g. Cartesia)"
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#07090e] px-3 py-2 text-xs font-mono text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
                />
              </div>
            </div>
          </section>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-400 transition-colors shadow-lg shadow-indigo-500/20 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Save Configuration
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
