"use client";

import React, { useState } from "react";
import { ShieldCheck, Clock, CheckCircle2, XCircle, Inbox } from "lucide-react";
import type { BoardState } from "@/lib/types";
import { ProposalCard } from "./ProposalCard";

interface DecisionQueueViewProps {
  state: BoardState;
  onDecideProposal: (
    proposalId: string,
    decision: "approve" | "reject",
    editedPayload?: Record<string, unknown>
  ) => Promise<void>;
}

type FilterType = "pending" | "executed" | "rejected" | "all";

export function DecisionQueueView({
  state,
  onDecideProposal,
}: DecisionQueueViewProps) {
  const [filter, setFilter] = useState<FilterType>("pending");

  const execById = new Map(state.executives.map((e) => [e.id, e]));

  const pendingCount = state.proposals.filter(
    (p) => p.status === "pending"
  ).length;
  const executedCount = state.proposals.filter(
    (p) => p.status === "executed" || p.status === "approved"
  ).length;
  const rejectedCount = state.proposals.filter(
    (p) => p.status === "rejected" || p.status === "failed"
  ).length;

  const filtered = state.proposals.filter((p) => {
    if (filter === "pending") return p.status === "pending";
    if (filter === "executed")
      return p.status === "executed" || p.status === "approved";
    if (filter === "rejected")
      return p.status === "rejected" || p.status === "failed";
    return true;
  });

  const tabs: {
    id: FilterType;
    label: string;
    count: number;
    Icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: "pending", label: "Pending", count: pendingCount, Icon: Clock },
    {
      id: "executed",
      label: "Executed",
      count: executedCount,
      Icon: CheckCircle2,
    },
    { id: "rejected", label: "Rejected", count: rejectedCount, Icon: XCircle },
    {
      id: "all",
      label: "All",
      count: state.proposals.length,
      Icon: ShieldCheck,
    },
  ];

  return (
    <div className="flex flex-col h-full min-h-0">
      <header className="shrink-0 border-b border-white/[0.07] bg-[#090c14]/90 px-6 py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
              <ShieldCheck className="h-4.5 w-4.5" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-zinc-100">
                Human-in-the-Loop Decision Queue
              </h1>
              <p className="text-xs text-zinc-400">
                Review, edit payloads, approve, or reject external actions
                proposed by your AI executives.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-white/[0.07] bg-[#07090e] p-1">
            {tabs.map(({ id, label, count, Icon }) => {
              const active = filter === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilter(id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-white/10 text-white"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                      active
                        ? "bg-indigo-500/30 text-indigo-200"
                        : "bg-white/[0.05] text-zinc-400"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-6">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full max-w-sm mx-auto text-center py-16">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.03] text-zinc-500 mb-3">
              <Inbox className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-medium text-zinc-200">
              No {filter === "all" ? "" : filter} proposals
            </h3>
            <p className="mt-1 text-xs text-zinc-500">
              When executives propose emails, social posts, Slack updates, or
              calendar events, they will appear here for your sign-off.
            </p>
          </div>
        ) : (
          <div className="max-w-4xl mx-auto space-y-4">
            {filtered.map((proposal) => (
              <ProposalCard
                key={proposal.id}
                proposal={proposal}
                executive={execById.get(proposal.executiveId)}
                onDecide={onDecideProposal}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
