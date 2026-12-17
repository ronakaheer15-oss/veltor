import { getRuntimeEnv } from "./store";
import type { ApprovalProposal } from "./types";

export interface GeneratedMediaResult {
  kind: "image" | "reel";
  mimeType: string;
  dataUrl?: string;
  note: string;
}

export async function generateGeminiMedia(params: {
  kind: "image" | "reel";
  prompt: string;
}): Promise<GeneratedMediaResult> {
  const apiKey = getRuntimeEnv("GEMINI_API_KEY");
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is required in Settings.");
  }

  const { GoogleGenAI } = await import("@google/genai");
  const ai = new GoogleGenAI({ apiKey });

  if (params.kind === "image") {
    try {
      const res = await ai.models.generateImages({
        model: "imagen-3.0-generate-002",
        prompt: params.prompt,
        config: {
          numberOfImages: 1,
          aspectRatio: "1:1",
        },
      });
      const b64 = res.generatedImages?.[0]?.image?.imageBytes;
      if (b64) {
        return {
          kind: "image",
          mimeType: "image/png",
          dataUrl: `data:image/png;base64,${b64}`,
          note: "Generated with Gemini Imagen 3.",
        };
      }
    } catch {
      // Fallback to Gemini native image generation model if Imagen 3 is unavailable on tier
    }

    try {
      const fallback = await ai.models.generateContent({
        model: "gemini-2.5-flash-image",
        contents: params.prompt,
        config: { responseModalities: ["IMAGE", "TEXT"] },
      });
      const parts = fallback.candidates?.[0]?.content?.parts ?? [];
      for (const p of parts) {
        if (p.inlineData?.data) {
          const mime = p.inlineData.mimeType || "image/png";
          return {
            kind: "image",
            mimeType: mime,
            dataUrl: `data:${mime};base64,${p.inlineData.data}`,
            note: "Generated with Gemini 2.5 Flash Image.",
          };
        }
      }
    } catch {
      // Fall back to Pollinations AI if Gemini image tier hits 429 quota
    }

    const seed = Math.floor(Math.random() * 1_000_000);
    const pollUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
      params.prompt
    )}?width=1080&height=1080&nologo=true&seed=${seed}`;
    const pollRes = await fetch(pollUrl);
    if (pollRes.ok) {
      const mime = pollRes.headers.get("content-type") || "image/jpeg";
      const buf = Buffer.from(await pollRes.arrayBuffer());
      if (buf.length > 0) {
        return {
          kind: "image",
          mimeType: mime,
          dataUrl: `data:${mime};base64,${buf.toString("base64")}`,
          note: "Generated custom visual via AI image fallback (Gemini image quota limited).",
        };
      }
    }
    throw new Error("Image generation did not return image bytes.");
  }

  // AI Reel (9:16 vertical video via Gemini Veo)
  let operation = await ai.models.generateVideos({
    model: "veo-2.0-generate-001",
    prompt: params.prompt,
    config: {
      aspectRatio: "9:16",
      numberOfVideos: 1,
    },
  });

  for (let i = 0; i < 12 && !operation.done; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    operation = await ai.operations.getVideosOperation({ operation });
  }

  const videoUri = operation.response?.generatedVideos?.[0]?.video?.uri;
  if (!videoUri) {
    throw new Error(
      "Veo video generation is still processing or unavailable on your current Gemini API tier."
    );
  }

  const dlRes = await fetch(`${videoUri}&key=${encodeURIComponent(apiKey)}`);
  if (!dlRes.ok) {
    throw new Error(`Failed to download generated Reel (${dlRes.status}).`);
  }
  const buf = Buffer.from(await dlRes.arrayBuffer());
  return {
    kind: "reel",
    mimeType: "video/mp4",
    dataUrl: `data:video/mp4;base64,${buf.toString("base64")}`,
    note: "Generated 9:16 AI Reel with Gemini Veo 2.",
  };
}

export async function autoGenerateMediaForProposals(
  proposals: ApprovalProposal[]
): Promise<ApprovalProposal[]> {
  const apiKey = getRuntimeEnv("GEMINI_API_KEY");
  if (!apiKey) return proposals;

  const updated: ApprovalProposal[] = [];
  for (const prop of proposals) {
    if (prop.platform !== "instagram" && prop.platform !== "youtube") {
      updated.push(prop);
      continue;
    }

    const prompt = String(
      prop.payload?.media_prompt ??
        prop.payload?.caption ??
        prop.summary ??
        prop.title
    ).trim();

    if (!prompt) {
      updated.push(prop);
      continue;
    }

    const wantsReel = /\b(reel|video|short|9:16)\b/i.test(
      `${prop.title} ${prop.summary} ${prop.actionName}`
    );

    try {
      const cleanPayload = { ...(prop.payload ?? {}) };
      for (const urlKey of ["image_url", "media_url"] as const) {
        const val = cleanPayload[urlKey];
        if (
          typeof val === "string" &&
          /unsplash\.com|example\.com/i.test(val)
        ) {
          delete cleanPayload[urlKey];
        }
      }

      const media = await generateGeminiMedia({
        kind: wantsReel ? "reel" : "image",
        prompt,
      });
      updated.push({
        ...prop,
        payload: {
          ...cleanPayload,
          generated_media_kind: media.kind,
          generated_media_url: media.dataUrl,
          generated_media_note: media.note,
        },
      });
    } catch {
      if (wantsReel) {
        try {
          const fallbackImg = await generateGeminiMedia({
            kind: "image",
            prompt,
          });
          updated.push({
            ...prop,
            payload: {
              ...prop.payload,
              generated_media_kind: fallbackImg.kind,
              generated_media_url: fallbackImg.dataUrl,
              generated_media_note: `${fallbackImg.note} (Veo video unavailable on current tier; generated visual frame)`,
            },
          });
          continue;
        } catch {
          // Keep proposal without generated media if quota/tier fails
        }
      }
      updated.push(prop);
    }
  }
  return updated;
}
