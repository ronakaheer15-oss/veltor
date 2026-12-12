import { readComposioLiveContext } from "./composio";
import type { PlatformConnection, PlatformId } from "./types";

export interface WebSearchHit {
  title: string;
  url: string;
  snippet: string;
}

export async function searchDuckDuckGo(query: string): Promise<WebSearchHit[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    const res = await fetch(
      `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        },
        signal: controller.signal,
        cache: "no-store",
      }
    );
    clearTimeout(timer);
    if (!res.ok) return [];
    const html = await res.text();

    const hits: WebSearchHit[] = [];
    const linkRegex = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    const snippetRegex = /<a[^>]*class="result__snippet"[^>]*>([\s\S]*?)<\/a>/gi;
    const snippets: string[] = [];
    let sMatch: RegExpExecArray | null;
    while ((sMatch = snippetRegex.exec(html)) !== null) {
      snippets.push(sMatch[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim());
    }

    let lMatch: RegExpExecArray | null;
    let idx = 0;
    while ((lMatch = linkRegex.exec(html)) !== null && hits.length < 6) {
      let rawUrl = lMatch[1];
      const uddg = rawUrl.match(/uddg=([^&]+)/);
      if (uddg) {
        try {
          rawUrl = decodeURIComponent(uddg[1]);
        } catch {
          // keep rawUrl
        }
      }
      const title = lMatch[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      if (rawUrl.startsWith("http") && title) {
        hits.push({
          title,
          url: rawUrl,
          snippet: snippets[idx] ?? "",
        });
      }
      idx++;
    }
    return hits;
  } catch {
    return [];
  }
}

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
    const txt = res.text?.trim();
    if (txt) return txt;
  } catch {
    // Fall back to DuckDuckGo live web search on 429 or search quota limits
  }

  const hits = await searchDuckDuckGo(query);
  if (hits.length === 0) return "No live web results returned.";
  return hits
    .map((h, i) => `${i + 1}. ${h.title}\nURL: ${h.url}\n${h.snippet}`)
    .join("\n\n");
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
