"use client";

import React, { useState } from "react";
import {
  Lightbulb,
  Sparkles,
  FlaskConical,
  ExternalLink,
  Rocket,
  Trash2,
  Loader2,
  ShieldAlert,
  CheckCircle2,
  Users,
} from "lucide-react";
import type { BoardState, IdeaSimulation } from "@/lib/types";

interface IdeationLabViewProps {
  state: BoardState;
  onRefreshState: (nextState: BoardState) => void;
  onExecuteIdea: (idea: IdeaSimulation) => Promise<void>;
  onToast: (type: "success" | "error", msg: string) => void;
}

export function IdeationLabView({
  state,
  onRefreshState,
  onExecuteIdea,
  onToast,
}: IdeationLabViewProps) {
  const [seedIdea, setSeedIdea] = useState("");
  const [focusArea, setFocusArea] = useState("");
  const [runningMode, setRunningMode] = useState<"validate" | "generate" | null>(null);
  const [executingId, setExecutingId] = useState<string | null>(null);

  const ideas = state.ideas ?? [];

  const handleRun = async (mode: "validate" | "generate") => {
    if (mode === "validate" && !seedIdea.trim()) {
      onToast("error", "Enter your idea first, or click Generate Verified Ideas.");
      return;
    }
    setRunningMode(mode);
    try {
      const res = await fetch("/api/ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          seedIdea: seedIdea.trim() || undefined,
          focusArea: focusArea.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Simulation failed.");
      if (data.state) onRefreshState(data.state);
      if (mode === "validate") setSeedIdea("");
      onToast(
        "success",
        mode === "validate"
          ? "Idea verified & simulated!"
          : "Generated 3 web-verified ideas!"
      );
    } catch (err) {
      onToast(
        "error",
        err instanceof Error ? err.message : "Failed to run simulation."
      );
    } finally {
      setRunningMode(null);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/ideas?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed.");
      if (data.state) onRefreshState(data.state);
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Delete failed.");
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <header className="shrink-0 border-b border-white/[0.07] bg-[#090c14]/90 px-6 py-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
              <FlaskConical className="h-4.5 w-4.5" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-zinc-100">
                Ideation &amp; Simulation Lab
              </h1>
              <p className="text-xs text-zinc-400">
                Powered by Founder Skills (3-Lens Board Critique + 20-Buyer Consumer Panel + Live Web Verification).
              </p>
            </div>
          </div>
          <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-[11px] font-medium text-indigo-300">
            Live Google Search + Simulation
          </span>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Controls */}
        <section className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Validate & Simulate */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#0b0e16] p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-300">
              <Lightbulb className="h-4 w-4 text-amber-400" />
              <span>Validate &amp; Simulate My Idea</span>
            </div>
            <p className="text-xs text-zinc-400">
              Paste any raw idea—even if you lack the domain knowledge. We verify it on the live web, run a 3-lens board critique &amp; buyer panel, and build a step-by-step execution plan.
            </p>
            <textarea
              rows={3}
              value={seedIdea}
              onChange={(e) => setSeedIdea(e.target.value)}
              placeholder="e.g. Launch a limited-edition NFC-tagged streetwear hoodie drop with QR unlockable styling videos..."
              className="w-full rounded-xl border border-white/10 bg-[#07090e] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/50 focus:outline-none"
            />
            <button
              type="button"
              disabled={runningMode !== null}
              onClick={() => handleRun("validate")}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
            >
              {runningMode === "validate" ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Verifying on Internet &amp; Simulating...</span>
                </>
              ) : (
                <>
                  <FlaskConical className="h-4 w-4" />
                  <span>Verify &amp; Simulate Idea</span>
                </>
              )}
            </button>
          </div>

          {/* Generate Verified Ideas */}
          <div className="rounded-2xl border border-white/[0.08] bg-[#0b0e16] p-5 space-y-3 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                <Sparkles className="h-4 w-4 text-indigo-400" />
                <span>Generate Verified Creative Ideas</span>
              </div>
              <p className="text-xs text-zinc-400">
                Let your AI Board research real market gaps and propose 3 creative, high-margin, executable ideas tailored to{" "}
                <strong className="text-zinc-200">{state.settings.companyName}</strong>.
              </p>
              <input
                type="text"
                value={focusArea}
                onChange={(e) => setFocusArea(e.target.value)}
                placeholder="Optional focus (e.g. AI SaaS, B2B service, D2C brand, or blank for diverse ideas)..."
                className="w-full rounded-xl border border-white/10 bg-[#07090e] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
              />
            </div>
            <button
              type="button"
              disabled={runningMode !== null}
              onClick={() => handleRun("generate")}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-400 transition-colors disabled:opacity-50"
            >
              {runningMode === "generate" ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Researching &amp; Simulating 3 Ideas...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Generate 3 Verified Ideas</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* Results */}
        <section className="max-w-5xl mx-auto space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Simulated &amp; Verified Ideas ({ideas.length})
          </h2>

          {ideas.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/10 bg-[#0b0e16]/60 p-10 text-center text-xs text-zinc-500">
              No simulations yet. Paste an idea or click <strong>Generate 3 Verified Ideas</strong> above.
            </div>
          ) : (
            ideas.map((idea) => {
              const verdictClass =
                idea.verdict === "high-potential"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : idea.verdict === "needs-pivot"
                    ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                    : "border-rose-500/30 bg-rose-500/10 text-rose-300";

              return (
                <div
                  key={idea.id}
                  className="rounded-2xl border border-white/[0.08] bg-[#0b0e16] p-5 space-y-4"
                >
                  {/* Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 max-w-2xl">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-semibold text-zinc-100">
                          {idea.refinedTitle}
                        </h3>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase ${verdictClass}`}
                        >
                          {idea.verdict}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-300 leading-relaxed">
                        {idea.concept}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={executingId === idea.id}
                        onClick={async () => {
                          setExecutingId(idea.id);
                          try {
                            await onExecuteIdea(idea);
                          } finally {
                            setExecutingId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors disabled:opacity-50"
                      >
                        {executingId === idea.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Rocket className="h-3.5 w-3.5" />
                        )}
                        Execute with Board
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(idea.id)}
                        className="rounded-xl border border-white/10 bg-white/[0.04] p-1.5 text-zinc-400 hover:text-rose-400"
                        aria-label="Delete idea"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Scores & Economics */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-xl border border-white/[0.06] bg-[#07090e] p-3">
                      <div className="text-[10px] text-zinc-500">Feasibility</div>
                      <div className="text-base font-bold text-zinc-100">
                        {idea.feasibilityScore}/100
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/[0.06] bg-[#07090e] p-3">
                      <div className="text-[10px] text-zinc-500">Market Demand</div>
                      <div className="text-base font-bold text-zinc-100">
                        {idea.marketDemandScore}/100
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/[0.06] bg-[#07090e] p-3">
                      <div className="text-[10px] text-zinc-500">Startup Cost</div>
                      <div className="text-sm font-semibold text-zinc-100">
                        {idea.webVerification.estimatedStartupCost}
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/[0.06] bg-[#07090e] p-3">
                      <div className="text-[10px] text-zinc-500">Est. Margin / Break-even</div>
                      <div className="text-sm font-semibold text-emerald-300">
                        {idea.webVerification.estimatedMargin} · {idea.simulation.breakEvenTimeline}
                      </div>
                    </div>
                  </div>

                  {/* Founder Skills: Board Review & Consumer Panel */}
                  {(idea.boardReview || idea.consumerPanel) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {idea.boardReview && (
                        <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/[0.04] p-3.5 space-y-1.5">
                          <div className="flex items-center justify-between text-xs font-semibold text-indigo-300">
                            <span className="inline-flex items-center gap-1.5">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              3-Lens Board Vote: {idea.boardReview.vote}
                            </span>
                            <span className="font-mono text-[10px]">
                              Offers {idea.boardReview.offersScore}/10 · Monopoly {idea.boardReview.monopolyScore}/10 · Product {idea.boardReview.productScore}/10
                            </span>
                          </div>
                          {idea.boardReview.conditions?.length > 0 && (
                            <ul className="list-disc list-inside text-[11px] text-zinc-300 space-y-0.5">
                              {idea.boardReview.conditions.map((c, i) => (
                                <li key={i}>{c}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}

                      {idea.consumerPanel && (
                        <div className="rounded-xl border border-sky-500/20 bg-sky-500/[0.04] p-3.5 space-y-1.5">
                          <div className="flex items-center justify-between text-xs font-semibold text-sky-300">
                            <span className="inline-flex items-center gap-1.5">
                              <Users className="h-3.5 w-3.5" />
                              Simulated Buyer Panel
                            </span>
                            <span className="font-mono text-[11px]">
                              {idea.consumerPanel.buyRate}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-300">
                            <strong>Top Objections:</strong>{" "}
                            {idea.consumerPanel.topObjections?.join(" · ")}
                          </p>
                          <p className="text-[11px] text-emerald-300">
                            <strong>What Flips No → Yes:</strong>{" "}
                            {idea.consumerPanel.whatFlipsNo}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Scenario Simulation */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div className="rounded-xl border border-emerald-500/15 bg-[#07090e] p-3">
                      <div className="text-[10px] font-semibold uppercase text-emerald-400 mb-1">
                        Best Case (90d)
                      </div>
                      <p className="text-zinc-300 text-[11px]">{idea.simulation.bestCase}</p>
                    </div>
                    <div className="rounded-xl border border-white/[0.06] bg-[#07090e] p-3">
                      <div className="text-[10px] font-semibold uppercase text-zinc-400 mb-1">
                        Realistic Base Case
                      </div>
                      <p className="text-zinc-300 text-[11px]">{idea.simulation.baseCase}</p>
                    </div>
                    <div className="rounded-xl border border-rose-500/15 bg-[#07090e] p-3">
                      <div className="text-[10px] font-semibold uppercase text-rose-400 mb-1">
                        Worst Case / Downside
                      </div>
                      <p className="text-zinc-300 text-[11px]">{idea.simulation.worstCase}</p>
                    </div>
                  </div>

                  {/* Web Verification + Execution Roadmap */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        Internet Verification &amp; Competitors
                      </div>
                      <p className="text-xs text-zinc-300 leading-relaxed">
                        {idea.webVerification.summary}
                      </p>
                      {idea.webVerification.competitors.length > 0 && (
                        <div className="text-[11px] text-zinc-400">
                          <strong>Competitors:</strong>{" "}
                          {idea.webVerification.competitors.join(", ")}
                        </div>
                      )}
                      {idea.simulation.keyRisks.length > 0 && (
                        <div className="flex items-start gap-1.5 text-[11px] text-amber-300">
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                          <span>Risks: {idea.simulation.keyRisks.join(" · ")}</span>
                        </div>
                      )}
                      {idea.webVerification.sources.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {idea.webVerification.sources.slice(0, 4).map((src, i) => (
                            <a
                              key={i}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[10px] text-indigo-300 hover:bg-white/[0.08]"
                            >
                              <span className="truncate max-w-[160px]">{src.title}</span>
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        Step-by-Step Execution Roadmap
                      </div>
                      <div className="space-y-1.5">
                        {idea.executionRoadmap.map((r, i) => (
                          <div
                            key={i}
                            className="rounded-lg border border-white/[0.06] bg-[#07090e] px-3 py-2 text-[11px] flex items-start gap-2"
                          >
                            <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 font-bold text-indigo-300 shrink-0">
                              {r.ownerRole}
                            </span>
                            <span className="text-zinc-300">
                              <strong className="text-zinc-100">{r.step}:</strong> {r.action}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </section>
      </div>
    </div>
  );
}
