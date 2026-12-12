import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLog,
  deleteKpi,
  deleteVendor,
  readBoardState,
  upsertKpi,
  upsertVendor,
} from "@/lib/store";
import type { KpiMetric, VendorRecord } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      type?: "vendor" | "kpi";
      vendor?: Partial<VendorRecord>;
      kpi?: Partial<KpiMetric>;
    };

    const now = new Date().toISOString();

    if (body.type === "vendor" && body.vendor?.name?.trim()) {
      const record: VendorRecord = {
        id: body.vendor.id || `vendor_${Date.now()}`,
        name: body.vendor.name.trim(),
        category: body.vendor.category?.trim() || "Supplier",
        website: body.vendor.website?.trim(),
        email: body.vendor.email?.trim(),
        priceRange: body.vendor.priceRange?.trim(),
        moq: body.vendor.moq?.trim(),
        status: body.vendor.status ?? "researching",
        notes: body.vendor.notes?.trim(),
        updatedAt: now,
      };
      const state = await upsertVendor(record);
      await appendAuditLog({
        id: `audit_${Date.now()}`,
        timestamp: now,
        actor: state.settings.founderName,
        action: "UPSERT_VENDOR",
        target: record.name,
        status: "info",
        details: `${record.status}${record.email ? ` • ${record.email}` : ""}`,
      });
      return NextResponse.json({ state: await readBoardState() });
    }

    if (body.type === "kpi" && body.kpi?.label?.trim() && body.kpi?.value?.trim()) {
      const metric: KpiMetric = {
        id: body.kpi.id || `kpi_${Date.now()}`,
        label: body.kpi.label.trim(),
        value: body.kpi.value.trim(),
        target: body.kpi.target?.trim(),
        trend: body.kpi.trend ?? "flat",
        updatedAt: now,
      };
      const state = await upsertKpi(metric);
      await appendAuditLog({
        id: `audit_${Date.now()}`,
        timestamp: now,
        actor: state.settings.founderName,
        action: "UPSERT_KPI",
        target: metric.label,
        status: "info",
        details: `${metric.value}${metric.target ? ` (target: ${metric.target})` : ""}`,
      });
      return NextResponse.json({ state: await readBoardState() });
    }

    return NextResponse.json({ error: "Invalid memory payload" }, { status: 400 });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to save memory";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const type = req.nextUrl.searchParams.get("type");
    const id = req.nextUrl.searchParams.get("id");
    if (!type || !id) {
      return NextResponse.json({ error: "type and id are required" }, { status: 400 });
    }
    const state =
      type === "vendor" ? await deleteVendor(id) : await deleteKpi(id);
    return NextResponse.json({ state });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to delete memory item";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
