import { NextRequest, NextResponse } from "next/server";
import { runScheduledTask } from "@/lib/scheduler";
import {
  addSchedule,
  appendAuditLog,
  deleteSchedule,
  readBoardState,
  updateSchedule,
} from "@/lib/store";
import type { ScheduleItem } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      title?: string;
      prompt?: string;
      executiveId?: string;
      intervalMinutes?: number;
    };

    const title = body.title?.trim();
    const prompt = body.prompt?.trim();
    if (!title || !prompt) {
      return NextResponse.json(
        { error: "title and prompt are required" },
        { status: 400 }
      );
    }

    const intervalMinutes = Math.max(5, Number(body.intervalMinutes ?? 1440));
    const now = new Date();
    const item: ScheduleItem = {
      id: `sched_${Date.now()}`,
      title,
      prompt,
      executiveId: body.executiveId?.trim() || undefined,
      intervalMinutes,
      enabled: true,
      nextRunAt: new Date(now.getTime() + intervalMinutes * 60_000).toISOString(),
      createdAt: now.toISOString(),
    };

    const state = await addSchedule(item);
    await appendAuditLog({
      id: `audit_${Date.now()}`,
      timestamp: new Date().toISOString(),
      actor: state.settings.founderName,
      action: "CREATE_SCHEDULE",
      target: title,
      status: "info",
      details: `Runs every ${intervalMinutes} min`,
    });

    return NextResponse.json({ schedule: item, state: await readBoardState() });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to create schedule";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      id?: string;
      enabled?: boolean;
      runNow?: boolean;
    };

    if (!body.id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }

    const current = await readBoardState();
    const target = (current.schedules ?? []).find((s) => s.id === body.id);
    if (!target) {
      return NextResponse.json({ error: "Schedule not found" }, { status: 404 });
    }

    if (body.runNow) {
      await runScheduledTask(target);
      return NextResponse.json({ state: await readBoardState() });
    }

    const state = await updateSchedule(body.id, {
      enabled: typeof body.enabled === "boolean" ? body.enabled : !target.enabled,
    });
    return NextResponse.json({ state });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to update schedule";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }
    const state = await deleteSchedule(id);
    return NextResponse.json({ state });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to delete schedule";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
