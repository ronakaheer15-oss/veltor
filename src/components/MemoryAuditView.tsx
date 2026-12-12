"use client";

import React, { useState } from "react";
import {
  Database,
  TrendingUp,
  Package,
  ScrollText,
  Plus,
  Trash2,
  Loader2,
} from "lucide-react";
import type { BoardState, VendorRecord } from "@/lib/types";

interface MemoryAuditViewProps {
  state: BoardState;
  onRefreshState: (nextState: BoardState) => void;
  onToast: (type: "success" | "error", msg: string) => void;
}

export function MemoryAuditView({
  state,
  onRefreshState,
  onToast,
}: MemoryAuditViewProps) {
  const [kpiLabel, setKpiLabel] = useState("");
  const [kpiValue, setKpiValue] = useState("");
  const [kpiTarget, setKpiTarget] = useState("");

  const [vendorName, setVendorName] = useState("");
  const [vendorEmail, setVendorEmail] = useState("");
  const [vendorWebsite, setVendorWebsite] = useState("");
  const [vendorPrice, setVendorPrice] = useState("");
  const [vendorMoq, setVendorMoq] = useState("");
  const [vendorStatus, setVendorStatus] = useState<VendorRecord["status"]>("researching");
  const [saving, setSaving] = useState(false);

  const kpis = state.kpis ?? [];
  const vendors = state.vendors ?? [];
  const logs = state.auditLogs ?? [];

  const handleAddKpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kpiLabel.trim() || !kpiValue.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "kpi",
          kpi: { label: kpiLabel, value: kpiValue, target: kpiTarget || undefined },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save KPI.");
      if (data.state) onRefreshState(data.state);
      setKpiLabel("");
      setKpiValue("");
      setKpiTarget("");
      onToast("success", "KPI saved to Executive Memory.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Failed to save KPI.");
    } finally {
      setSaving(false);
    }
  };

  const handleAddVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorName.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "vendor",
          vendor: {
            name: vendorName,
            category: "Apparel Supplier",
            email: vendorEmail || undefined,
            website: vendorWebsite || undefined,
            priceRange: vendorPrice || undefined,
            moq: vendorMoq || undefined,
            status: vendorStatus,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save vendor.");
      if (data.state) onRefreshState(data.state);
      setVendorName("");
      setVendorEmail("");
      setVendorWebsite("");
      setVendorPrice("");
      setVendorMoq("");
      onToast("success", "Vendor saved to Executive Memory.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Failed to save vendor.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (type: "vendor" | "kpi", id: string) => {
    try {
      const res = await fetch(
        `/api/memory?type=${encodeURIComponent(type)}&id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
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
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            <Database className="h-4.5 w-4.5" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-zinc-100">
              Executive Memory, Vendors &amp; Audit Logs
            </h1>
            <p className="text-xs text-zinc-400">
              Persistent company KPIs, researched suppliers, and a full audit trail of every executive action.
            </p>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-6 space-y-8">
        {/* KPIs */}
        <section className="max-w-6xl mx-auto space-y-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-emerald-400" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Company KPIs ({kpis.length})
            </h2>
          </div>

          <form onSubmit={handleAddKpi} className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Metric (e.g. Sample Budget)"
              value={kpiLabel}
              onChange={(e) => setKpiLabel(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#0b0e16] px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
              required
            />
            <input
              type="text"
              placeholder="Current Value (e.g. $500)"
              value={kpiValue}
              onChange={(e) => setKpiValue(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#0b0e16] px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
              required
            />
            <input
              type="text"
              placeholder="Target (optional)"
              value={kpiTarget}
              onChange={(e) => setKpiTarget(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#0b0e16] px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Add KPI
            </button>
          </form>

          {kpis.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {kpis.map((k) => (
                <div
                  key={k.id}
                  className="rounded-xl border border-white/[0.08] bg-[#0b0e16] p-3.5 flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="text-[11px] text-zinc-400">{k.label}</div>
                    <div className="mt-1 text-lg font-bold text-zinc-100">{k.value}</div>
                    {k.target && (
                      <div className="text-[10px] text-emerald-400 mt-0.5">Target: {k.target}</div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete("kpi", k.id)}
                    className="text-zinc-600 hover:text-rose-400"
                    aria-label="Delete KPI"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Vendors / Suppliers */}
        <section className="max-w-6xl mx-auto space-y-3">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-amber-400" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Vendor &amp; Supplier Tracker ({vendors.length})
            </h2>
          </div>

          <form
            onSubmit={handleAddVendor}
            className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2 rounded-xl border border-white/[0.08] bg-[#0b0e16] p-3"
          >
            <input
              type="text"
              placeholder="Supplier name"
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#07090e] px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600"
              required
            />
            <input
              type="email"
              placeholder="Email"
              value={vendorEmail}
              onChange={(e) => setVendorEmail(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#07090e] px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600"
            />
            <input
              type="text"
              placeholder="Website"
              value={vendorWebsite}
              onChange={(e) => setVendorWebsite(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#07090e] px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600"
            />
            <input
              type="text"
              placeholder="Price range"
              value={vendorPrice}
              onChange={(e) => setVendorPrice(e.target.value)}
              className="rounded-lg border border-white/10 bg-[#07090e] px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600"
            />
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="MOQ"
                value={vendorMoq}
                onChange={(e) => setVendorMoq(e.target.value)}
                className="w-20 rounded-lg border border-white/10 bg-[#07090e] px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600"
              />
              <select
                value={vendorStatus}
                onChange={(e) => setVendorStatus(e.target.value as VendorRecord["status"])}
                className="flex-1 rounded-lg border border-white/10 bg-[#07090e] px-2 py-1.5 text-xs text-zinc-100"
              >
                <option value="researching">Researching</option>
                <option value="contacted">Contacted</option>
                <option value="quoted">Quoted</option>
                <option value="approved">Approved</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Supplier
            </button>
          </form>

          <div className="rounded-2xl border border-white/[0.08] bg-[#0b0e16] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.07] bg-white/[0.02] text-zinc-400">
                    <th className="py-2.5 px-4">Supplier</th>
                    <th className="py-2.5 px-3">Email</th>
                    <th className="py-2.5 px-3">Price</th>
                    <th className="py-2.5 px-3">MOQ</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {vendors.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-zinc-500">
                        No suppliers tracked yet—add one above or ask your executives to research suppliers.
                      </td>
                    </tr>
                  ) : (
                    vendors.map((v) => (
                      <tr key={v.id} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 px-4 font-medium text-zinc-100">
                          <div>{v.name}</div>
                          {v.website && (
                            <div className="text-[10px] text-indigo-400 truncate max-w-[180px]">
                              {v.website}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-zinc-300 font-mono text-[11px]">
                          {v.email || "—"}
                        </td>
                        <td className="py-2.5 px-3 text-zinc-300">{v.priceRange || "—"}</td>
                        <td className="py-2.5 px-3 text-zinc-300">{v.moq || "—"}</td>
                        <td className="py-2.5 px-3">
                          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] capitalize text-zinc-300">
                            {v.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDelete("vendor", v.id)}
                            className="text-zinc-500 hover:text-rose-400"
                            aria-label="Delete vendor"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Audit Log */}
        <section className="max-w-6xl mx-auto space-y-3">
          <div className="flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-sky-400" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Audit Log ({logs.length})
            </h2>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#0b0e16] divide-y divide-white/[0.05]">
            {logs.length === 0 ? (
              <div className="p-6 text-center text-xs text-zinc-500">
                No audit events recorded yet.
              </div>
            ) : (
              logs.slice(0, 50).map((entry) => (
                <div
                  key={entry.id}
                  className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        entry.status === "success"
                          ? "bg-emerald-400"
                          : entry.status === "error"
                          ? "bg-rose-400"
                          : "bg-indigo-400"
                      }`}
                    />
                    <span className="font-mono text-[11px] text-zinc-300 font-semibold">
                      {entry.action}
                    </span>
                    <span className="text-zinc-400 truncate">{entry.target}</span>
                    {entry.details && (
                      <span className="text-zinc-500 truncate hidden md:inline">
                        — {entry.details}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-zinc-500 shrink-0">
                    {entry.actor} · {new Date(entry.timestamp).toLocaleString()}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
