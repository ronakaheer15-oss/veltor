import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { getRuntimeEnv } from "./store";
import type { ApprovalProposal } from "./types";

const execFileAsync = promisify(execFile);

export interface GeneratedMediaResult {
  kind: "image" | "reel";
  mimeType: string;
  dataUrl?: string;
  note: string;
}

async function generateFluxImageBytes(
  prompt: string,
  width: number,
  height: number
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  try {
    const seed = Math.floor(Math.random() * 1_000_000);
    const initRes = await fetch(
      "https://black-forest-labs-flux-1-schnell.hf.space/gradio_api/call/infer",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data: [prompt, seed, true, width, height, 4],
        }),
      }
    );
    if (!initRes.ok) return null;

    const initJson = (await initRes.json()) as { event_id?: string };
    if (!initJson.event_id) return null;

    const sseRes = await fetch(
      `https://black-forest-labs-flux-1-schnell.hf.space/gradio_api/call/infer/${initJson.event_id}`
    );
    if (!sseRes.ok) return null;

    const sseText = await sseRes.text();
    const dataLine = sseText
      .split(/\r?\n/)
      .find((line) => line.startsWith("data: "));
    if (!dataLine) return null;

    const parsed = JSON.parse(dataLine.slice(6)) as Array<{ url?: string }>;
    const fileUrl = parsed?.[0]?.url;
    if (!fileUrl) return null;

    const imgRes = await fetch(fileUrl);
    if (!imgRes.ok) return null;

    const webpBuf = Buffer.from(await imgRes.arrayBuffer());
    if (webpBuf.length === 0) return null;

    // Convert WebP -> JPEG via ffmpeg so Instagram Graph API and Telegram accept it natively
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "veltor-img-"));
    try {
      const inPath = path.join(tmpDir, "in.webp");
      const outPath = path.join(tmpDir, "out.jpg");
      await fs.writeFile(inPath, webpBuf);
      await execFileAsync("ffmpeg", ["-y", "-i", inPath, "-q:v", "2", outPath]);
      const jpgBuf = await fs.readFile(outPath);
      return { buffer: jpgBuf, mimeType: "image/jpeg" };
    } catch {
      return { buffer: webpBuf, mimeType: "image/webp" };
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  } catch {
    return null;
  }
}

async function generateHighQualityImage(
  prompt: string,
  width = 1024,
  height = 1024
): Promise<{ buffer: Buffer; mimeType: string; note: string }> {
  const apiKey = getRuntimeEnv("GEMINI_API_KEY");
  if (apiKey) {
    const { GoogleGenAI } = await import("@google/genai");
    const ai = new GoogleGenAI({ apiKey });

    for (const model of ["gemini-3.1-flash-image-preview", "gemini-2.5-flash-image"]) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: prompt,
          config: { responseModalities: ["IMAGE", "TEXT"] },
        });
        const parts = res.candidates?.[0]?.content?.parts ?? [];
        for (const p of parts) {
          if (p.inlineData?.data) {
            const mimeType = p.inlineData.mimeType || "image/png";
            return {
              buffer: Buffer.from(p.inlineData.data, "base64"),
              mimeType,
              note: `Generated with ${model}.`,
            };
          }
        }
      } catch {
        // Try next model or FLUX.1-schnell
      }
    }
  }

  const enhancedPrompt = `${prompt}, editorial fashion campaign photography, ultra-sharp fabric texture, soft studio lighting, 85mm f/1.8 lens, high contrast, clean composition`;
  const flux = await generateFluxImageBytes(enhancedPrompt, width, height);
  if (flux) {
    return {
      buffer: flux.buffer,
      mimeType: flux.mimeType,
      note: "Generated with FLUX.1-schnell studio pipeline.",
    };
  }

  // Backup fallback if HF ZeroGPU is temporarily rate-limited
  const seed = Math.floor(Math.random() * 1_000_000);
  const pollUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
    enhancedPrompt
  )}?width=${width}&height=${height}&nologo=true&seed=${seed}`;
  const pollRes = await fetch(pollUrl);
  if (pollRes.ok) {
    const mimeType = pollRes.headers.get("content-type") || "image/jpeg";
    const buffer = Buffer.from(await pollRes.arrayBuffer());
    if (buffer.length > 0) {
      return {
        buffer,
        mimeType,
        note: "Generated via backup AI image fallback.",
      };
    }
  }

  throw new Error("All image generation backends are temporarily busy.");
}

async function buildReelFromFluxScenes(prompt: string): Promise<Buffer> {
  // Generate 1 crisp hero image (avoids HF ZeroGPU 3x concurrent rate limits)
  // and derive 3 distinct 9:16 cinematic camera movements (Hook detail, Full look, Hero outro)
  const hero = await generateHighQualityImage(
    `Editorial luxury fashion campaign photo, ${prompt}, 9:16 vertical framing`,
    768,
    1024
  );

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "veltor-reel-"));
  try {
    const ext = hero.mimeType.includes("png") ? "png" : "jpg";
    const heroPath = path.join(tmpDir, `hero.${ext}`);
    await fs.writeFile(heroPath, hero.buffer);

    const outMp4 = path.join(tmpDir, "reel.mp4");
    // 3 distinct dynamic 9:16 camera shots from the hero frame + 0.5s crossfades -> ~9.5s 1080x1920 MP4
    const filterComplex = [
      "[0:v]scale=1440:2560:force_original_aspect_ratio=increase,crop=1080:1920:x='(iw-1080)/2':y='0',zoompan=z='min(zoom+0.0022,1.18)':x='iw/2-(iw/zoom/2)':y='ih*0.28-(ih/zoom/2)':d=88:s=1080x1920:fps=25,setsar=1[v0]",
      "[0:v]scale=1440:2560:force_original_aspect_ratio=increase,crop=1080:1920,zoompan=z='if(lte(zoom,1.0),1.16,max(1.001,zoom-0.0018))':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=88:s=1080x1920:fps=25,setsar=1[v1]",
      "[0:v]scale=1440:2560:force_original_aspect_ratio=increase,crop=1080:1920,zoompan=z='min(zoom+0.0015,1.12)':x='iw/2-(iw/zoom/2)':y='ih*0.55-(ih/zoom/2)':d=88:s=1080x1920:fps=25,setsar=1[v2]",
      "[v0][v1]xfade=transition=fade:duration=0.5:offset=3.0[v01]",
      "[v01][v2]xfade=transition=fade:duration=0.5:offset=6.0,format=yuv420p[vout]",
    ].join(";");

    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-i", heroPath,
        "-filter_complex", filterComplex,
        "-map", "[vout]",
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-crf", "23",
        "-movflags", "+faststart",
        outMp4,
      ],
      { timeout: 60_000 }
    );

    return await fs.readFile(outMp4);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function generateGeminiMedia(params: {
  kind: "image" | "reel";
  prompt: string;
}): Promise<GeneratedMediaResult> {
  if (params.kind === "image") {
    const img = await generateHighQualityImage(params.prompt, 1024, 1024);
    return {
      kind: "image",
      mimeType: img.mimeType,
      dataUrl: `data:${img.mimeType};base64,${img.buffer.toString("base64")}`,
      note: img.note,
    };
  }

  // AI Reel (9:16 vertical video): try Gemini Veo 2 first, then render a real 9:16 MP4 Reel via FLUX.1 + ffmpeg
  const apiKey = getRuntimeEnv("GEMINI_API_KEY");
  if (apiKey) {
    try {
      const { GoogleGenAI } = await import("@google/genai");
      const ai = new GoogleGenAI({ apiKey });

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
      if (videoUri) {
        const dlRes = await fetch(`${videoUri}&key=${encodeURIComponent(apiKey)}`);
        if (dlRes.ok) {
          const buf = Buffer.from(await dlRes.arrayBuffer());
          return {
            kind: "reel",
            mimeType: "video/mp4",
            dataUrl: `data:video/mp4;base64,${buf.toString("base64")}`,
            note: "Generated 9:16 AI Reel with Gemini Veo 2.",
          };
        }
      }
    } catch {
      // Fall back to FLUX.1-schnell + ffmpeg multi-scene 9:16 MP4 Reel
    }
  }

  const mp4Buf = await buildReelFromFluxScenes(params.prompt);
  return {
    kind: "reel",
    mimeType: "video/mp4",
    dataUrl: `data:video/mp4;base64,${mp4Buf.toString("base64")}`,
    note: "Generated 9:16 multi-scene AI Reel (FLUX.1-schnell + FFmpeg motion).",
  };
}

export async function autoGenerateMediaForProposals(
  proposals: ApprovalProposal[]
): Promise<ApprovalProposal[]> {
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
              generated_media_note: fallbackImg.note,
            },
          });
          continue;
        } catch {
          // Ignore if fallback also fails
        }
      }
      updated.push(prop);
    }
  }
  return updated;
}
