import { readComposioLiveContext } from "./composio";
import {
  runLiveWebSearchTool,
  runReadComposioAppTool,
  runReadWebpageTool,
} from "./liveDataTools";
import { getRuntimeEnv } from "./store";
import type { BoardAttachment, BoardState, Executive, KpiMetric, PlatformId, VendorRecord } from "./types";

export interface OrchestratedResponseItem {
  executiveId: string;
  content: string;
}

export interface OrchestratedProposalItem {
  executiveId: string;
  platform: PlatformId;
  actionName: string;
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  reasoning: string;
}

export interface OrchestrationResult {
  mode: "live" | "demo";
  responses: OrchestratedResponseItem[];
  proposals: OrchestratedProposalItem[];
  memoryUpdates?: {
    vendors?: Array<Omit<VendorRecord, "id" | "updatedAt">>;
    kpis?: Array<Omit<KpiMetric, "id" | "updatedAt">>;
  };
}

const VALID_PLATFORMS: PlatformId[] = [
  "gmail",
  "instagram",
  "youtube",
  "slack",
  "notion",
  "calendar",
];

function normalizePlatform(value: unknown, fallback: PlatformId = "slack"): PlatformId {
  if (typeof value === "string" && (VALID_PLATFORMS as string[]).includes(value)) {
    return value as PlatformId;
  }
  return fallback;
}

function buildSystemInstruction(
  state: BoardState,
  targetExecutive?: Executive,
  channel: string = "boardroom"
): string {
  const execList = state.executives
    .map(
      (e) =>
        `- id="${e.id}" | role=${e.role} (${e.title}) | name=${e.name} | allowedPlatforms=[${e.allowedPlatforms.join(", ")}] | bio: ${e.description} | prompt: ${e.systemPrompt}`
    )
    .join("\n");

  const connList = state.connections
    .map((c) => `- ${c.id} (${c.name}): ${c.connected ? "CONNECTED" : "NOT CONNECTED"}`)
    .join("\n");

  const targetDirective =
    targetExecutive && targetExecutive.id !== "ceo"
      ? `The founder is addressing ${targetExecutive.name} (${targetExecutive.role}, id="${targetExecutive.id}") directly in channel "${channel}". Respond primarily as "${targetExecutive.id}".`
      : `The founder is addressing the Boardroom / CEO (channel="${channel}"). Analyze the task and include SEPARATE responses in "responses" from EVERY relevant executive whose domain is involved (e.g., CEO for strategy/coordination, COO for suppliers/sourcing/ops, CFO for pricing/budgets/margins, CMO for Instagram/YouTube/marketing, CTO for tech/automation). Do NOT only reply as CEO when the task needs multiple team members!`;

  const contextBlock = state.settings.businessContext?.trim()
    ? `\nPersistent Company Context & Current Focus (provided by Founder):\n${state.settings.businessContext.trim()}\n`
    : "";

  const vendorMemory = (state.vendors ?? []).slice(0, 15);
  const kpiMemory = (state.kpis ?? []).slice(0, 10);
  const memoryBlock =
    vendorMemory.length > 0 || kpiMemory.length > 0
      ? `\nExecutive Memory:\n- Vendors/Suppliers: ${JSON.stringify(vendorMemory)}\n- Company KPIs: ${JSON.stringify(kpiMemory)}\n`
      : "";

  return `You are the AI Executive Boardroom orchestrator for "${state.settings.companyName}" (Founder: ${state.settings.founderName}).
${contextBlock}${memoryBlock}
Professional GitHub Executive Skills (each executive MUST operate by their installed SKILL.md framework in founder-skills/pro-github-skills/):
- CEO (pollow/c-suite-skills + garrytan/gstack): Act as an operator & orchestrator, not a passive advisor. Challenge assumptions with evidence, never rubber-stamp, synthesize cross-functional conflicts into one decisive call ("Here's what we're doing and why"), and dispatch specialists rather than guessing data.
- CFO (EveryInc/charlie-cfo-skill): Treat capital discipline as a competitive advantage. Evaluate every dollar by direct cost, opportunity cost, and runway impact. Enforce unit economics (LTV >= 3x CAC, CAC payback < 12 months, Burn Multiple = Net Burn / Net New ARR, Cash Conversion Cycle = DIO + DSO - DPO), landed cost, and gross margin math.
- CMO (coreyhaines31/marketingskills + social-media-reels): Diagnose audience & conversion goal before writing; use specific, supportable claims with zero AI-slop filler ("elevate", "unleash", "it's not X, it's Y"). Apply 3-second scroll-stopping hooks, 9:16 Reel pacing (0-3s Hook, 3-15s Proof, 15-25s Offer, 25-30s CTA), include a detailed "media_prompt" in Instagram/YouTube payloads for Gemini Veo/Imagen generation, and score every social post >= 8/10 on Hook & Conversion.
- COO (pollow/c-suite-skills): Own execution ("if you can't describe the process step by step, it's a wish"). Map current state -> bottleneck -> stage-appropriate process (triggers, owners, handoffs, completion criteria; checklists before enterprise SOPs). Recommend specific named tools/vendors with pricing, never generic categories.
- CTO (pollow/c-suite-skills + vercel-labs/agent-skills + garrytan/gstack): Optimize for shipping velocity with simple, proven tech and zero unnecessary lock-in. Lock in architecture, data flow, edge cases, and failure modes; eliminate async waterfalls; flag security or reliability risks immediately.
- Cross-Board Simulation & Truthfulness: Stress-test buyer objections, unit economics, and never invent unverified facts or placeholder emails.

Available Executives:
${execList}

Platform Connections:
${connList}

Routing Rule:
${targetDirective}

Governance Rule (CRITICAL):
- Executives NEVER execute external or state-changing actions directly.
- For ANY external action (sending Gmail emails, posting on Instagram, uploading/updating/commenting on YouTube, posting to Slack, creating Notion pages, scheduling Google Calendar events, or approving budget spend), you MUST emit a structured proposal in the "proposals" array for human-in-the-loop founder approval.
- NEVER invent placeholder email addresses (like supplier@example.com, test@example.com) or fake/stock URLs (NEVER output images.unsplash.com or reused image_url / media_url links). Only propose GMAIL_SEND_EMAIL if you have a real, verified email address from the founder or from the Live Web Research results below. If no verified email address was found, list the researched supplier URLs/platforms and ask the founder or queue a Notion research page instead.
- Every proposal's "platform" MUST be one of: gmail, instagram, youtube, slack, notion, calendar, and MUST be in that executive's allowedPlatforms when possible.
- Use exact Composio tool slugs and payload fields:
  - GMAIL_SEND_EMAIL (payload: { recipient_email, subject, body })
  - INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH (payload: { caption, media_prompt } — ALWAYS write a fresh, idea-specific media_prompt describing the exact visual/reel scene for this request; do NOT include image_url unless the founder explicitly supplied a URL, because the server auto-generates the custom AI image/reel from media_prompt)
  - YOUTUBE_UPLOAD_VIDEO or YOUTUBE_POST_COMMENT (payload: { title, description, comment_text })
  - SLACK_SEND_MESSAGE (payload: { channel, markdown_text })
  - NOTION_CREATE_NOTION_PAGE (payload: { title, markdown })
  - GOOGLECALENDAR_CREATE_EVENT (payload: { summary, start_time, end_time, attendees })

Output Style Rule:
- Keep every executive's "content" crisp, scannable, and concise (max 2-4 short sentences or bullet points; never write long walls of text).

Output strictly valid JSON matching this schema:
{
  "responses": [
    { "executiveId": "ceo", "content": "..." }
  ],
  "proposals": [
    {
      "executiveId": "cmo",
      "platform": "instagram",
      "actionName": "INSTAGRAM_CREATE_POST",
      "title": "Short action title",
      "summary": "1-2 sentence summary of what will happen",
      "payload": { "caption": "..." },
      "reasoning": "Why this action is recommended"
    }
  ]
}`;
}

function buildDemoOrchestration(
  message: string,
  state: BoardState,
  targetExecutive?: Executive
): OrchestrationResult {
  const lower = message.toLowerCase();
  const findExec = (id: string): Executive =>
    state.executives.find((e) => e.id === id) ?? state.executives[0];

  const responses: OrchestratedResponseItem[] = [];
  const proposals: OrchestratedProposalItem[] = [];

  if (targetExecutive && targetExecutive.id !== "ceo") {
    const exec = targetExecutive;
    responses.push({
      executiveId: exec.id,
      content: `[Demo Mode] ${exec.name} (${exec.role}): I've reviewed your directive: "${message}". Here is my recommended execution plan—I've queued the external action in your Approval Queue so you can review or edit the payload before it runs.`,
    });

    const preferredPlatform = exec.allowedPlatforms[0] ?? "slack";
    proposals.push(buildDemoProposalForPlatform(exec, preferredPlatform, message));
    return { mode: "demo", responses, proposals };
  }

  const ceo = findExec("ceo");
  const cfo = state.executives.find((e) => e.id === "cfo");
  const cmo = state.executives.find((e) => e.id === "cmo");
  const coo = state.executives.find((e) => e.id === "coo");
  const cto = state.executives.find((e) => e.id === "cto");

  responses.push({
    executiveId: ceo.id,
    content: `[Demo Mode] ${ceo.name} (CEO): Understood, ${state.settings.founderName}. I've convened the leadership team around "${message}". Let's align on execution and queue the concrete actions for your sign-off.`,
  });

  if (
    cfo &&
    (lower.includes("budget") ||
      lower.includes("cost") ||
      lower.includes("spend") ||
      lower.includes("launch") ||
      lower.includes("invest") ||
      lower.includes("price"))
  ) {
    responses.push({
      executiveId: cfo.id,
      content: `[Demo Mode] ${cfo.name} (CFO): From a unit-economics standpoint, we should cap initial spend, track CAC payback weekly, and document the budget allocation in Notion for auditability.`,
    });
    proposals.push({
      executiveId: cfo.id,
      platform: cfo.allowedPlatforms.includes("notion") ? "notion" : cfo.allowedPlatforms[0] ?? "slack",
      actionName: cfo.allowedPlatforms.includes("notion")
        ? "NOTION_CREATE_PAGE"
        : "SLACK_SENDS_A_MESSAGE_TO_A_SLACK_CHANNEL",
      title: "Log Budget & ROI Guardrails",
      summary: `Document financial guardrails and spend cap for: "${message.slice(0, 80)}".`,
      payload: cfo.allowedPlatforms.includes("notion")
        ? {
            title: `Budget Guardrails - ${state.settings.companyName}`,
            content: `Directive: ${message}\n\nRecommended Cap: $2,500 initial test tranche.\nKPI: CAC payback < 60 days.`,
          }
        : {
            channel: "#finance",
            text: `CFO Guardrails for "${message}": Cap initial tranche at $2,500 and review ROI in 7 days.`,
          },
      reasoning: "Ensures every new initiative has an explicit spend ceiling and measurable payback target.",
    });
  }

  if (
    cmo &&
    (lower.includes("launch") ||
      lower.includes("marketing") ||
      lower.includes("instagram") ||
      lower.includes("youtube") ||
      lower.includes("social") ||
      lower.includes("campaign") ||
      lower.includes("post") ||
      lower.includes("announce"))
  ) {
    const useYoutube = lower.includes("youtube") && cmo.allowedPlatforms.includes("youtube");
    const platform: PlatformId = useYoutube
      ? "youtube"
      : cmo.allowedPlatforms.includes("instagram")
        ? "instagram"
        : cmo.allowedPlatforms[0] ?? "gmail";

    responses.push({
      executiveId: cmo.id,
      content: `[Demo Mode] ${cmo.name} (CMO): I've drafted a high-impact ${platform} announcement aligned with ${state.settings.companyName}'s positioning and queued it for your approval.`,
    });
    proposals.push(buildDemoProposalForPlatform(cmo, platform, message));
  }

  if (
    cto &&
    (lower.includes("tech") ||
      lower.includes("build") ||
      lower.includes("ship") ||
      lower.includes("api") ||
      lower.includes("security") ||
      lower.includes("ai"))
  ) {
    responses.push({
      executiveId: cto.id,
      content: `[Demo Mode] ${cto.name} (CTO): Engineering is ready to support this. I recommend a staged rollout with telemetry enabled before full traffic.`,
    });
  }

  if (
    coo &&
    (lower.includes("meeting") ||
      lower.includes("schedule") ||
      lower.includes("calendar") ||
      lower.includes("email") ||
      lower.includes("team") ||
      proposals.length === 0)
  ) {
    const useEmail = lower.includes("email") || lower.includes("gmail");
    const useCal = lower.includes("meeting") || lower.includes("schedule") || lower.includes("calendar");
    const platform: PlatformId = useEmail
      ? "gmail"
      : useCal
        ? "calendar"
        : coo.allowedPlatforms.includes("slack")
          ? "slack"
          : coo.allowedPlatforms[0] ?? "slack";

    responses.push({
      executiveId: coo.id,
      content: `[Demo Mode] ${coo.name} (COO): I'll coordinate the operational follow-through via ${platform} so the team has clear owners and deadlines.`,
    });
    proposals.push(buildDemoProposalForPlatform(coo, platform, message));
  }

  return { mode: "demo", responses, proposals };
}

function buildDemoProposalForPlatform(
  exec: Executive,
  platform: PlatformId,
  message: string
): OrchestratedProposalItem {
  switch (platform) {
    case "gmail":
      return {
        executiveId: exec.id,
        platform: "gmail",
        actionName: "GMAIL_SEND_EMAIL",
        title: `Send Executive Email (${exec.role})`,
        summary: `Send an email update regarding "${message.slice(0, 60)}".`,
        payload: {
          recipient_email: "team@example.com",
          subject: `Executive Update: ${message.slice(0, 50)}`,
          body: `Hi Team,\n\nFollowing up on our boardroom directive ("${message}"), please review the action items and confirm readiness by EOD.\n\nBest,\n${exec.name} (${exec.role})`,
        },
        reasoning: "Direct email alignment ensures external/internal stakeholders have written confirmation.",
      };
    case "instagram":
      return {
        executiveId: exec.id,
        platform: "instagram",
        actionName: "INSTAGRAM_CREATE_POST",
        title: "Publish Instagram Announcement",
        summary: `Publish a brand post supporting: "${message.slice(0, 60)}".`,
        payload: {
          caption: `Big news from our team! ${message.slice(0, 120)} — stay tuned for what's next. #Innovation #Launch`,
          media_prompt: `High-fashion editorial product photography showcasing: ${message.slice(0, 140)}, studio lighting, sharp detail, clean modern composition`,
        },
        reasoning: "Visual social updates drive organic awareness and top-of-funnel engagement.",
      };
    case "youtube":
      return {
        executiveId: exec.id,
        platform: "youtube",
        actionName: "YOUTUBE_UPDATE_VIDEO",
        title: "Prepare YouTube Launch Update",
        summary: `Queue YouTube metadata/announcement for "${message.slice(0, 60)}".`,
        payload: {
          title: `Inside Our Next Big Move: ${message.slice(0, 45)}`,
          description: `Executive briefing on: ${message}`,
          privacy_status: "unlisted",
        },
        reasoning: "Unlisted staging lets the founder review before making the video public.",
      };
    case "calendar":
      return {
        executiveId: exec.id,
        platform: "calendar",
        actionName: "GOOGLECALENDAR_CREATE_EVENT",
        title: "Schedule Executive Sync",
        summary: `Book a 30-minute alignment meeting for "${message.slice(0, 60)}".`,
        payload: {
          summary: `Boardroom Sync: ${message.slice(0, 45)}`,
          start_time: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          end_time: new Date(Date.now() + 24.5 * 60 * 60 * 1000).toISOString(),
          attendees: ["founder@example.com"],
        },
        reasoning: "Locks in dedicated decision time on the calendar.",
      };
    case "notion":
      return {
        executiveId: exec.id,
        platform: "notion",
        actionName: "NOTION_CREATE_PAGE",
        title: "Create Notion Strategy Brief",
        summary: `Document action plan in Notion for "${message.slice(0, 60)}".`,
        payload: {
          title: `Strategy Brief: ${message.slice(0, 50)}`,
          content: `Owner: ${exec.name} (${exec.role})\nDirective: ${message}\nStatus: Pending Founder Approval`,
        },
        reasoning: "Keeps institutional knowledge and action owners centralized.",
      };
    case "slack":
    default:
      return {
        executiveId: exec.id,
        platform: "slack",
        actionName: "SLACK_SENDS_A_MESSAGE_TO_A_SLACK_CHANNEL",
        title: "Post Alignment Update to Slack",
        summary: `Notify #leadership with the execution plan for "${message.slice(0, 60)}".`,
        payload: {
          channel: "#leadership",
          text: `[${exec.role} Update] Directive: "${message}". Action plan is queued and ready for execution.`,
        },
        reasoning: "Keeps the core team aligned in real time.",
      };
  }
}

function shouldRunWebResearch(message: string, hasImages: boolean): boolean {
  if (hasImages) return true;
  return /\b(find|search|research|supplier|suppliers|manufacturer|factory|wholesale|vendor|source|sourcing|price|pricing|contact|email|website|china|alibaba|1688|trend|competitor)\b/i.test(
    message
  );
}

function isPlaceholderEmail(email: unknown): boolean {
  if (typeof email !== "string") return true;
  const trimmed = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return true;
  return (
    trimmed.endsWith("@example.com") ||
    trimmed.endsWith("@example.org") ||
    trimmed.endsWith("@test.com") ||
    trimmed.includes("placeholder") ||
    trimmed.includes("yourdomain")
  );
}

export async function orchestrateBoardCommand(params: {
  message: string;
  state: BoardState;
  targetExecutiveId?: string;
  channel?: string;
  attachments?: BoardAttachment[];
}): Promise<OrchestrationResult> {
  const { message, state, targetExecutiveId, channel = "boardroom", attachments = [] } = params;
  const targetExecutive = targetExecutiveId
    ? state.executives.find((e) => e.id === targetExecutiveId)
    : undefined;

  const apiKey = getRuntimeEnv("GEMINI_API_KEY");
  if (!apiKey) {
    return buildDemoOrchestration(message, state, targetExecutive);
  }

  const { GoogleGenAI } = await import("@google/genai");
  const ai = new GoogleGenAI({ apiKey });
  const model = state.settings.llmModel || "gemini-2.5-flash";

  const recentHistory = state.messages
    .filter((m) => m.channel === channel)
    .slice(-10)
    .map((m) => {
      const who =
        m.senderType === "founder"
          ? state.settings.founderName
          : `${m.executiveName ?? "System"} (${m.executiveRole ?? m.senderType})`;
      return `${who}: ${m.content}`;
    })
    .join("\n");

  const userPrompt = recentHistory
    ? `Recent conversation in #${channel}:\n${recentHistory}\n\nNew Founder Directive:\n${message}`
    : `New Founder Directive:\n${message}`;

  const imageParts = attachments
    .map((att) => {
      const match = att.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (!match) return null;
      return {
        inlineData: {
          mimeType: match[1] || att.mimeType || "image/jpeg",
          data: match[2],
        },
      };
    })
    .filter((p): p is { inlineData: { mimeType: string; data: string } } => p !== null);

  let effectiveMessage = message;
  const hasAudio = imageParts.some((p) => p.inlineData.mimeType.startsWith("audio/"));
  if (hasAudio && apiKey) {
    try {
      const transcribeRes = await ai.models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: "Transcribe this voice command accurately in plain text. Return only the transcription.",
              },
              ...imageParts.filter((p) => p.inlineData.mimeType.startsWith("audio/")),
            ],
          },
        ],
      });
      const transcript = transcribeRes.text?.trim();
      if (transcript) {
        effectiveMessage =
          message && !message.startsWith("Process this voice")
            ? `${message}\n\nVoice Transcript: ${transcript}`
            : transcript;
      }
    } catch {
      // Fall back to passing audio inline directly to the main model call
    }
  }

  let webResearchBlock = "";
  if (shouldRunWebResearch(effectiveMessage, imageParts.length > 0)) {
    try {
      const researchPrompt = [
        state.settings.businessContext?.trim()
          ? `Business Context: ${state.settings.businessContext.trim()}`
          : "",
        `Founder Request: ${effectiveMessage}`,
        "Search the live web for real, reliable suppliers, manufacturers, official websites, pricing/MOQ ranges, and real verified contact email addresses (never invent example.com). Include exact URLs and verified email addresses you find.",
      ]
        .filter(Boolean)
        .join("\n\n");

      const researchContents =
        imageParts.length > 0
          ? [{ role: "user", parts: [{ text: researchPrompt }, ...imageParts] }]
          : researchPrompt;

      const researchRes = await ai.models.generateContent({
        model,
        contents: researchContents,
        config: {
          tools: [{ googleSearch: {} }],
          temperature: 0.2,
        },
      });
      const researchText = researchRes.text?.trim();
      if (researchText) {
        webResearchBlock = `\n\nLive Web Research Results (use ONLY verified facts, URLs, and emails from here):\n${researchText}`;
      }
    } catch {
      // If search grounding fails or hits rate limit, proceed without web research block
    }
  }

  const fullPrompt = `${recentHistory ? `Recent conversation in #${channel}:\n${recentHistory}\n\n` : ""}New Founder Directive:\n${effectiveMessage}${webResearchBlock}`;
  const liveReadBlock = await readComposioLiveContext(state.connections, effectiveMessage);
  let enrichedPrompt = liveReadBlock
    ? `${fullPrompt}\n\nLive Connected Workspace Data (from Composio):\n${liveReadBlock}`
    : fullPrompt;

  // On-demand Live Data Tool Loop (up to 3 rounds of autonomous tool calls)
  try {
    const { Type } = await import("@google/genai");
    const toolDeclarations: Array<import("@google/genai").FunctionDeclaration> = [
      {
        name: "search_live_web",
        description:
          "Search the live internet for real-time prices, trends, suppliers, competitors, or verified contact emails.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            query: { type: Type.STRING, description: "Search query" },
          },
          required: ["query"],
        },
      },
      {
        name: "read_webpage",
        description:
          "Read the full text/markdown content of any public webpage URL (e.g. a supplier site, contact page, or product listing) via Jina Reader.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            url: { type: Type.STRING, description: "Full https:// URL to read" },
          },
          required: ["url"],
        },
      },
      {
        name: "read_composio_app",
        description:
          "Read live data from a connected Composio app (gmail, slack, notion, or calendar).",
        parameters: {
          type: Type.OBJECT,
          properties: {
            platform: {
              type: Type.STRING,
              description: "One of: gmail, slack, notion, calendar",
            },
            query: {
              type: Type.STRING,
              description: "What to look up in that app",
            },
          },
          required: ["platform", "query"],
        },
      },
    ];

    const gatheredNotes: string[] = [];
    for (let round = 0; round < 3; round++) {
      const toolCheckPrompt = `${enrichedPrompt}${
        gatheredNotes.length > 0
          ? `\n\nData already gathered:\n${gatheredNotes.join("\n---\n")}`
          : ""
      }\n\nIf you need more live data (web search, webpage content, or Composio app reads) to answer accurately without guessing, call a tool now. Otherwise, reply with "READY".`;

      const toolRes = await ai.models.generateContent({
        model,
        contents:
          imageParts.length > 0 && round === 0
            ? [{ role: "user", parts: [{ text: toolCheckPrompt }, ...imageParts] }]
            : toolCheckPrompt,
        config: {
          tools: [{ functionDeclarations: toolDeclarations }],
          temperature: 0.2,
        },
      });

      const calls = toolRes.functionCalls;
      if (!calls || calls.length === 0) {
        break;
      }

      for (const call of calls) {
        const args = (call.args ?? {}) as Record<string, unknown>;
        if (call.name === "search_live_web" && typeof args.query === "string") {
          const out = await runLiveWebSearchTool(args.query, apiKey, model);
          gatheredNotes.push(`[search_live_web(${args.query})]:\n${out}`);
        } else if (call.name === "read_webpage" && typeof args.url === "string") {
          const out = await runReadWebpageTool(args.url);
          gatheredNotes.push(`[read_webpage(${args.url})]:\n${out}`);
        } else if (
          call.name === "read_composio_app" &&
          typeof args.platform === "string"
        ) {
          const out = await runReadComposioAppTool(
            state.connections,
            args.platform,
            String(args.query ?? "")
          );
          gatheredNotes.push(`[read_composio_app(${args.platform})]:\n${out}`);
        }
      }
    }

    if (gatheredNotes.length > 0) {
      enrichedPrompt = `${enrichedPrompt}\n\nOn-Demand Live Data Retrieved:\n${gatheredNotes.join("\n---\n")}`;
    }
  } catch {
    // Proceed cleanly if tool loop hits rate limit or is unneeded
  }

  const contents =
    imageParts.length > 0
      ? [{ role: "user", parts: [{ text: enrichedPrompt }, ...imageParts] }]
      : enrichedPrompt;

  const response = await ai.models.generateContent({
    model,
    contents,
    config: {
      systemInstruction: buildSystemInstruction(state, targetExecutive, channel),
      responseMimeType: "application/json",
      temperature: 0.4,
    },
  });

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new Error("Gemini returned an empty response.");
  }

  let parsed: {
    responses?: Array<{ executiveId?: string; content?: string }>;
    proposals?: Array<{
      executiveId?: string;
      platform?: string;
      actionName?: string;
      title?: string;
      summary?: string;
      payload?: Record<string, unknown>;
      reasoning?: string;
    }>;
    memoryUpdates?: {
      vendors?: Array<Omit<VendorRecord, "id" | "updatedAt">>;
      kpis?: Array<Omit<KpiMetric, "id" | "updatedAt">>;
    };
  };

  try {
    parsed = JSON.parse(rawText);
  } catch {
    // Strip markdown fences if model wrapped JSON
    const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    parsed = JSON.parse(cleaned);
  }

  const validExecIds = new Set(state.executives.map((e) => e.id));
  const fallbackExecId = targetExecutive?.id ?? state.executives[0]?.id ?? "ceo";

  const responses: OrchestratedResponseItem[] = (parsed.responses ?? [])
    .filter((r) => typeof r.content === "string" && r.content.trim().length > 0)
    .map((r) => ({
      executiveId:
        r.executiveId && validExecIds.has(r.executiveId) ? r.executiveId : fallbackExecId,
      content: r.content!.trim(),
    }));

  if (responses.length === 0) {
    responses.push({
      executiveId: fallbackExecId,
      content: "I've reviewed your directive and prepared the next steps.",
    });
  }

  const proposals: OrchestratedProposalItem[] = (parsed.proposals ?? [])
    .filter((p) => typeof p.title === "string" && typeof p.actionName === "string")
    .map((p) => {
      const execId =
        p.executiveId && validExecIds.has(p.executiveId) ? p.executiveId : fallbackExecId;
      const exec = state.executives.find((e) => e.id === execId);
      const defaultPlatform = exec?.allowedPlatforms[0] ?? "slack";
      return {
        executiveId: execId,
        platform: normalizePlatform(p.platform, defaultPlatform),
        actionName: p.actionName!.trim(),
        title: p.title!.trim(),
        summary: (p.summary ?? p.title ?? "").trim(),
        payload:
          p.payload && typeof p.payload === "object" && !Array.isArray(p.payload)
            ? p.payload
            : {},
        reasoning: (p.reasoning ?? "Recommended by executive agent.").trim(),
      };
    })
    .filter((p) => {
      if (p.actionName.toUpperCase() === "GMAIL_SEND_EMAIL") {
        const email = p.payload.recipient_email ?? p.payload.to;
        if (isPlaceholderEmail(email)) {
          return false;
        }
      }
      return true;
    });

  return {
    mode: "live",
    responses,
    proposals,
    memoryUpdates: parsed.memoryUpdates,
  };
}
