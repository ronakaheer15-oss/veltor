import { readComposioLiveContext } from "./composio";
import type { PlatformConnection, PlatformId } from "./types";

export async function runLiveWebSearchTool(
  query: string,
  geminiApiKey: string,
  model: string
): Promise<string> {
  try {
    const { GoogleGenAI } = await import("@google/genai");
    const ai = new GoogleGenAI({ apiKey: geminiApiKey });
    const res = await ai.models.generateContent({
      model,
      contents: `Search the live web for: ${query}\nReturn factual findings, real URLs, prices, and any verified contact emails found.`,
      config: {
        tools: [{ googleSearch: {} }],
        temperature: 0.2,
      },
    });
    return res.text?.trim() || "No live web results returned.";
  } catch (err) {
    return `Web search error: ${err instanceof Error ? err.message : String(err)}`;
  }
}

export async function runReadWebpageTool(url: string): Promise<string> {
  const cleanUrl = url.trim();
  if (!/^https?:\/\//i.test(cleanUrl)) {
    return "Invalid URL: must start with http:// or https://";
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    const res = await fetch(`https://r.jina.ai/${cleanUrl}`, {
      headers: { Accept: "text/plain" },
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timer);

    if (!res.ok) {
      return `Failed to read webpage (${res.status}).`;
    }
    const text = await res.text();
    return text.slice(0, 6000) || "Page returned empty content.";
  } catch (err) {
    return `Webpage read error: ${err instanceof Error ? err.message : String(err)}`;
  }
}

export async function runReadComposioAppTool(
  connections: PlatformConnection[],
  platform: string,
  query: string
): Promise<string> {
  const normalized = platform.toLowerCase().trim() as PlatformId;
  const filtered = connections.filter((c) => c.id === normalized && c.connected);
  if (filtered.length === 0) {
    return `Platform "${platform}" is not currently connected in Composio.`;
  }
  const result = await readComposioLiveContext(filtered, `${platform} ${query}`);
  return result || `No recent data returned from ${platform}.`;
}
