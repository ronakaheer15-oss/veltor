import { NextRequest, NextResponse } from "next/server";
import { addExecutive, readBoardState } from "@/lib/store";
import type { Executive, PlatformId } from "@/lib/types";

const AVATAR_COLORS = ["#8b5cf6", "#ec4899", "#14b8a6", "#f97316", "#3b82f6", "#84cc16"];

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      role?: string;
      title?: string;
      name?: string;
      description?: string;
      systemPrompt?: string;
      allowedPlatforms?: PlatformId[];
      avatarColor?: string;
    };

    const role = body.role?.trim().toUpperCase();
    const name = body.name?.trim();
    const title = body.title?.trim() || role || "Executive";

    if (!role || !name) {
      return NextResponse.json(
        { error: "role and name are required" },
        { status: 400 }
      );
    }

    const current = await readBoardState();
    const baseId = role.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "exec";
    let id = baseId;
    let suffix = 1;
    while (current.executives.some((e) => e.id === id)) {
      id = `${baseId}-${suffix++}`;
    }

    const newExecutive: Executive = {
      id,
      role,
      title,
      name,
      avatarColor:
        body.avatarColor?.trim() ||
        AVATAR_COLORS[current.executives.length % AVATAR_COLORS.length],
      description:
        body.description?.trim() ||
        `Custom ${title} agent supporting ${current.settings.companyName}.`,
      systemPrompt:
        body.systemPrompt?.trim() ||
        `You are ${name}, ${title}. Provide focused, actionable executive guidance and propose external actions for founder approval when appropriate.`,
      allowedPlatforms:
        Array.isArray(body.allowedPlatforms) && body.allowedPlatforms.length > 0
          ? body.allowedPlatforms
          : ["slack", "notion"],
      isCustom: true,
    };

    const state = await addExecutive(newExecutive);
    return NextResponse.json({ executive: newExecutive, state }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create executive";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
