import { NextRequest, NextResponse } from "next/server";
import { persistRuntimeApiKeys, updateSettings } from "@/lib/store";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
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
    };

    if (
      typeof body.geminiApiKey === "string" ||
      typeof body.composioApiKey === "string" ||
      typeof body.dailyApiKey === "string" ||
      typeof body.sttApiKey === "string" ||
      typeof body.ttsApiKey === "string"
    ) {
      await persistRuntimeApiKeys({
        geminiApiKey: body.geminiApiKey,
        composioApiKey: body.composioApiKey,
        dailyApiKey: body.dailyApiKey,
        sttApiKey: body.sttApiKey,
        ttsApiKey: body.ttsApiKey,
      });
    }

    const patch: Partial<{
      companyName: string;
      founderName: string;
      pipecatServerUrl: string;
      businessContext: string;
      llmModel: string;
    }> = {};

    if (typeof body.companyName === "string" && body.companyName.trim()) {
      patch.companyName = body.companyName.trim();
    }
    if (typeof body.founderName === "string" && body.founderName.trim()) {
      patch.founderName = body.founderName.trim();
    }
    if (typeof body.pipecatServerUrl === "string") {
      patch.pipecatServerUrl = body.pipecatServerUrl.trim();
    }
    if (typeof body.businessContext === "string") {
      patch.businessContext = body.businessContext.trim();
    }
    if (typeof body.llmModel === "string" && body.llmModel.trim()) {
      patch.llmModel = body.llmModel.trim();
    }

    const state = await updateSettings(patch);
    return NextResponse.json({ settings: state.settings, state });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update settings";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
