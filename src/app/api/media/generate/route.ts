import { NextRequest, NextResponse } from "next/server";
import { generateGeminiMedia } from "@/lib/geminiMedia";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      kind?: "image" | "reel";
      prompt?: string;
    };

    const prompt = body.prompt?.trim();
    if (!prompt) {
      return NextResponse.json({ error: "prompt is required" }, { status: 400 });
    }

    const kind = body.kind === "reel" ? "reel" : "image";
    const result = await generateGeminiMedia({ kind, prompt });
    return NextResponse.json(result);
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Media generation failed";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
