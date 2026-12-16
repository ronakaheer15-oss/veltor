import fs from "node:fs/promises";
import path from "node:path";
import { searchDuckDuckGo } from "./liveDataTools";
import { getRuntimeEnv } from "./store";
import type { BoardState, IdeaSimulation } from "./types";

interface GroundingChunk {
  web?: { uri?: string; title?: string };
}

async function loadFounderSkillsContext(): Promise<string> {
  const skillsRoot = path.join(process.cwd(), "founder-skills");
  const files = [
    path.join(skillsRoot, "founder-board", "lenses.md"),
    path.join(skillsRoot, "founder-cfo", "SKILL.md"),
    path.join(skillsRoot, "founder-consumer", "SKILL.md"),
  ];
  const parts: string[] = [];
  for (const file of files) {
    try {
      const text = await fs.readFile(file, "utf8");
      parts.push(text.slice(0, 2200));
    } catch {
      // Ignore if a skill file is missing
    }
  }
  return parts.join("\n\n---\n\n");
}

export async function runIdeationAndSimulation(params: {
  mode: "validate" | "generate";
  seedIdea?: string;
  focusArea?: string;
  state: BoardState;
}): Promise<IdeaSimulation[]> {
  const { mode, seedIdea = "", focusArea = "", state } = params;
  const apiKey = getRuntimeEnv("GEMINI_API_KEY");
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is required in Settings to run live internet verification and simulation."
    );
  }

  const { GoogleGenAI } = await import("@google/genai");
  const ai = new GoogleGenAI({ apiKey });
  const model = state.settings.llmModel || "gemini-2.5-flash";

  const contextSummary = [
    `Company: ${state.settings.companyName} (Founder: ${state.settings.founderName})`,
    state.settings.businessContext?.trim()
      ? `Business Context: ${state.settings.businessContext.trim()}`
      : "",
    focusArea.trim() ? `Focus Area: ${focusArea.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const researchPrompt =
    mode === "validate"
      ? `${contextSummary}\n\nFounder's Raw Idea: "${seedIdea}"\n\nSearch the live internet to verify if this idea works in real life right now. Find real market demand signals, existing competitors, typical startup costs, margins, supplier/execution requirements, and key failure points. Cite real websites and data.`
      : `${contextSummary}\n\nSearch the live internet for 3 DIVERSE, creative, high-margin, real-world-verified business ideas${focusArea.trim() ? ` focused on "${focusArea.trim()}"` : " BEYOND just clothing or simple product bundling—include fresh high-growth categories (e.g. AI/automation services, B2B tools, digital products, subscription/community models, or high-margin consumer brands)"}. Verify each idea with real market trends, competitors, startup costs, and execution feasibility.`;

  let webResearchText = "";
  const groundedSources: Array<{ title: string; url: string }> = [];

  try {
    const searchRes = await ai.models.generateContent({
      model,
      contents: researchPrompt,
      config: {
        tools: [{ googleSearch: {} }],
        temperature: 0.3,
      },
    });

    webResearchText = searchRes.text?.trim() ?? "";

    const candidates = (
      searchRes as unknown as {
        candidates?: Array<{
          groundingMetadata?: { groundingChunks?: GroundingChunk[] };
        }>;
      }
    ).candidates;

    const chunks = candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const seenUrls = new Set<string>();
    for (const chunk of chunks) {
      const uri = chunk.web?.uri?.trim();
      const title = chunk.web?.title?.trim() || uri;
      if (uri && !seenUrls.has(uri)) {
        seenUrls.add(uri);
        groundedSources.push({ title: title ?? uri, url: uri });
      }
    }
  } catch {
    // Gemini googleSearch hit quota/429 — seamlessly fall back to DuckDuckGo live web search
    const ddgQuery =
      mode === "validate"
        ? `${seedIdea} market demand competitors pricing`
        : `${state.settings.companyName} ${focusArea || "trending clothing brand growth ideas"} 2026`;
    const hits = await searchDuckDuckGo(ddgQuery);
    if (hits.length > 0) {
      webResearchText = hits
        .map((h, i) => `${i + 1}. ${h.title} (${h.url}): ${h.snippet}`)
        .join("\n");
      for (const h of hits) {
        groundedSources.push({ title: h.title, url: h.url });
      }
    }
  }

  const founderSkillBlock = await loadFounderSkillsContext();

  const simPrompt = `You are the C-Suite Ideation & Simulation Engine (CEO + CFO + COO + CMO) for "${state.settings.companyName}".
${contextSummary}

Apply the installed Founder Skills Framework below to score and simulate every idea:
${founderSkillBlock ? `\n${founderSkillBlock}\n` : ""}

Mode: ${mode === "validate" ? `Validate, refine, and simulate this founder idea: "${seedIdea}"` : `Generate and simulate 3 DIVERSE, creative, real-world-verified, executable ideas${focusArea.trim() ? ` in "${focusArea.trim()}"` : " (think BEYOND basic clothing bundling—propose 3 genuinely different business/revenue models across tech, B2B, D2C, or digital services that can actually execute and scale)"}`}

Live Internet Verification Findings:
${webResearchText || "No additional search text returned."}

Verified Source URLs:
${JSON.stringify(groundedSources.slice(0, 10))}

Run a realistic business simulation for ${mode === "validate" ? "1 refined idea" : "3 distinct ideas"} using:
1. The 3-Lens Board Critique (Offers lens, Monopoly lens, Product lens — each scored 1-10, plus vote: FUND / FUND IF / PASS and conditions).
2. A 20-buyer Simulated Consumer Panel (realistic buyRate like "11 buy · 9 pass (55%)", topObjections, and whatFlipsNo).
3. Financial & Execution Simulation (bestCase, baseCase, worstCase, breakEvenTimeline, beginner-proof executionRoadmap).

Return strictly valid JSON:
{
  "ideas": [
    {
      "refinedTitle": "Clear, actionable title",
      "concept": "2-3 sentence explanation of what it is and why it works",
      "verdict": "high-potential" | "needs-pivot" | "risky",
      "feasibilityScore": 0-100,
      "marketDemandScore": 0-100,
      "executionDifficulty": "low" | "medium" | "high",
      "boardReview": {
        "vote": "2 FUND IF, 1 FUND",
        "offersScore": 8,
        "monopolyScore": 6,
        "productScore": 8,
        "conditions": ["Condition 1", "Condition 2"]
      },
      "consumerPanel": {
        "buyRate": "12 buy · 8 pass (60%)",
        "topObjections": ["Objection 1", "Objection 2"],
        "whatFlipsNo": "What change flips non-buyers to yes"
      },
      "webVerification": {
        "summary": "What live internet data/trends proved",
        "sources": [{ "title": "...", "url": "https://..." }],
        "competitors": ["Competitor 1", "Competitor 2"],
        "estimatedStartupCost": "$...",
        "estimatedMargin": "...%"
      },
      "simulation": {
        "bestCase": "90-day optimistic outcome with numbers",
        "baseCase": "90-day realistic outcome with numbers",
        "worstCase": "Downside scenario and max loss",
        "keyRisks": ["Risk 1", "Risk 2"],
        "breakEvenTimeline": "e.g. 4-6 weeks"
      },
      "executionRoadmap": [
        { "step": "Step 1", "ownerRole": "COO", "action": "Concrete executable step" }
      ]
    }
  ]
}`;

  let simRes;
  try {
    simRes = await ai.models.generateContent({
      model,
      contents: simPrompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0.35,
      },
    });
  } catch {
    simRes = await ai.models.generateContent({
      model: "gemini-2.5-flash-lite",
      contents: simPrompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0.35,
      },
    });
  }

  const rawText = simRes.text?.trim();
  if (!rawText) {
    throw new Error("Simulation engine returned an empty response.");
  }

  let parsed: { ideas?: Array<Partial<IdeaSimulation>> };
  try {
    parsed = JSON.parse(rawText);
  } catch {
    const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    parsed = JSON.parse(cleaned);
  }

  const now = Date.now();
  return (parsed.ideas ?? []).map((item, idx) => {
    const sources =
      Array.isArray(item.webVerification?.sources) &&
      item.webVerification!.sources.length > 0
        ? item.webVerification!.sources
        : groundedSources.slice(0, 5);

    return {
      id: `idea_${now}_${idx}`,
      mode,
      seedIdea: mode === "validate" ? seedIdea : focusArea || "AI-Generated Verified Idea",
      refinedTitle: item.refinedTitle?.trim() || "Refined Business Idea",
      concept: item.concept?.trim() || "",
      verdict:
        item.verdict === "high-potential" ||
        item.verdict === "needs-pivot" ||
        item.verdict === "risky"
          ? item.verdict
          : "needs-pivot",
      feasibilityScore: Math.max(0, Math.min(100, Number(item.feasibilityScore ?? 70))),
      marketDemandScore: Math.max(0, Math.min(100, Number(item.marketDemandScore ?? 70))),
      executionDifficulty:
        item.executionDifficulty === "low" ||
        item.executionDifficulty === "medium" ||
        item.executionDifficulty === "high"
          ? item.executionDifficulty
          : "medium",
      webVerification: {
        summary: item.webVerification?.summary || webResearchText.slice(0, 300),
        sources,
        competitors: item.webVerification?.competitors ?? [],
        estimatedStartupCost: item.webVerification?.estimatedStartupCost || "TBD",
        estimatedMargin: item.webVerification?.estimatedMargin || "TBD",
      },
      simulation: {
        bestCase: item.simulation?.bestCase || "",
        baseCase: item.simulation?.baseCase || "",
        worstCase: item.simulation?.worstCase || "",
        keyRisks: item.simulation?.keyRisks ?? [],
        breakEvenTimeline: item.simulation?.breakEvenTimeline || "TBD",
      },
      boardReview: item.boardReview,
      consumerPanel: item.consumerPanel,
      executionRoadmap: Array.isArray(item.executionRoadmap) ? item.executionRoadmap : [],
      createdAt: new Date(now + idx).toISOString(),
    };
  });
}
