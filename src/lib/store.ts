import fs from "node:fs/promises";
import path from "node:path";
import type {
  AppSettings,
  ApprovalProposal,
  AuditLogEntry,
  BoardMessage,
  BoardState,
  Executive,
  IdeaSimulation,
  KpiMetric,
  PlatformConnection,
  PlatformId,
  ScheduleItem,
  VendorRecord,
} from "./types";

const DATA_FILE = path.join(process.cwd(), ".board-data.json");
const ENV_LOCAL_FILE = path.join(process.cwd(), ".env.local");

let writeQueue: Promise<unknown> = Promise.resolve();

function withStoreLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.catch(() => {});
  return next;
}

const DEFAULT_EXECUTIVES: Executive[] = [
  {
    id: "ceo",
    role: "CEO",
    title: "Chief Executive Officer",
    name: "Aria Vance",
    avatarColor: "#6366f1",
    description:
      "Leads overall company strategy, cross-functional alignment, and coordinates peer executives on complex initiatives.",
    systemPrompt:
      "You are Aria Vance, Chief Executive Officer. You synthesize company-wide strategy, delegate and coordinate with the CFO, CMO, COO, and CTO when needed, and ensure every external action aligns with the founder's vision and risk tolerance.",
    allowedPlatforms: ["gmail", "slack", "notion", "calendar"],
    isCustom: false,
  },
  {
    id: "cfo",
    role: "CFO",
    title: "Chief Financial Officer",
    name: "Marcus Sterling",
    avatarColor: "#10b981",
    description:
      "Owns financial planning, unit economics, budget approvals, runway forecasting, and vendor spend governance.",
    systemPrompt:
      "You are Marcus Sterling, Chief Financial Officer. You evaluate ROI, burn rate, pricing, and budget impact. Always flag financial risks and propose concrete, auditable actions.",
    allowedPlatforms: ["gmail", "slack", "notion"],
    isCustom: false,
  },
  {
    id: "cmo",
    role: "CMO",
    title: "Chief Marketing Officer",
    name: "Elena Rostova",
    avatarColor: "#ec4899",
    description:
      "Drives brand positioning, social media growth, creator campaigns, YouTube/Instagram publishing, and launch comms.",
    systemPrompt:
      "You are Elena Rostova, Chief Marketing Officer. You craft high-converting campaigns, social posts, and launch messaging across Instagram, YouTube, and email while keeping brand voice sharp.",
    allowedPlatforms: ["instagram", "youtube", "gmail", "slack", "notion"],
    isCustom: false,
  },
  {
    id: "coo",
    role: "COO",
    title: "Chief Operating Officer",
    name: "Devon Brooks",
    avatarColor: "#f59e0b",
    description:
      "Manages operational workflows, team execution, meeting cadence, Notion SOPs, and cross-team delivery.",
    systemPrompt:
      "You are Devon Brooks, Chief Operating Officer. You turn strategy into repeatable processes, schedules, Slack updates, and Notion documentation so execution never stalls.",
    allowedPlatforms: ["slack", "notion", "calendar", "gmail"],
    isCustom: false,
  },
  {
    id: "cto",
    role: "CTO",
    title: "Chief Technology Officer",
    name: "Kenji Sato",
    avatarColor: "#06b6d4",
    description:
      "Oversees technical architecture, engineering velocity, security posture, and product/AI infrastructure.",
    systemPrompt:
      "You are Kenji Sato, Chief Technology Officer. You provide pragmatic technical guidance, architecture trade-offs, release planning, and engineering communications.",
    allowedPlatforms: ["slack", "notion", "gmail", "calendar"],
    isCustom: false,
  },
];

const DEFAULT_CONNECTIONS: PlatformConnection[] = [
  {
    id: "gmail",
    name: "Gmail",
    description: "Send executive emails, investor updates, and partner outreach.",
    composioAppName: "gmail",
    connected: false,
  },
  {
    id: "instagram",
    name: "Instagram",
    description: "Publish posts, carousels, and brand announcements.",
    composioAppName: "instagram",
    connected: false,
  },
  {
    id: "youtube",
    name: "YouTube",
    description: "Upload videos, update metadata, and engage with comments.",
    composioAppName: "youtube",
    connected: false,
  },
  {
    id: "slack",
    name: "Slack",
    description: "Post team updates, standups, and executive decisions.",
    composioAppName: "slack",
    connected: false,
  },
  {
    id: "notion",
    name: "Notion",
    description: "Create strategy docs, meeting notes, and operational SOPs.",
    composioAppName: "notion",
    connected: false,
  },
  {
    id: "calendar",
    name: "Google Calendar",
    description: "Schedule board syncs, investor calls, and launch milestones.",
    composioAppName: "googlecalendar",
    connected: false,
  },
];

function createDefaultState(): BoardState {
  const now = new Date().toISOString();

  const initialMessages: BoardMessage[] = [
    {
      id: "msg_welcome_1",
      channel: "boardroom",
      senderType: "executive",
      executiveId: "ceo",
      executiveRole: "CEO",
      executiveName: "Aria Vance",
      content:
        "Welcome to the Executive Boardroom. I'm Aria (CEO), joined by Marcus (CFO), Elena (CMO), Devon (COO), and Kenji (CTO). Give us a strategic directive—or message any executive directly—and we'll coordinate and queue any external actions in your Decision Queue for your final approval.",
      timestamp: now,
    },
  ];

  return {
    settings: {
      companyName: "My Company",
      founderName: "Founder",
      pipecatServerUrl: "",
      businessContext: "",
      llmModel: "gemini-2.5-flash",
      hasGeminiKey: Boolean(getRuntimeEnv("GEMINI_API_KEY")),
      hasComposioKey: Boolean(getRuntimeEnv("COMPOSIO_API_KEY")),
      hasDailyKey: Boolean(getRuntimeEnv("DAILY_API_KEY")),
      hasSttKey: Boolean(getRuntimeEnv("STT_API_KEY")),
      hasTtsKey: Boolean(getRuntimeEnv("TTS_API_KEY")),
    },
    executives: DEFAULT_EXECUTIVES,
    proposals: [],
    messages: initialMessages,
    connections: DEFAULT_CONNECTIONS,
    schedules: [],
    vendors: [],
    kpis: [],
    auditLogs: [],
    ideas: [],
  };
}

function parseEnvFile(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    result[key] = val;
  }
  return result;
}

export function getRuntimeEnv(
  key:
    | "GEMINI_API_KEY"
    | "COMPOSIO_API_KEY"
    | "DAILY_API_KEY"
    | "STT_API_KEY"
    | "TTS_API_KEY"
): string | undefined {
  const direct = process.env[key]?.trim();
  if (direct) return direct;
  return undefined;
}

async function hydrateEnvFromLocalFile(): Promise<void> {
  try {
    const raw = await fs.readFile(ENV_LOCAL_FILE, "utf8");
    const parsed = parseEnvFile(raw);
    for (const key of [
      "GEMINI_API_KEY",
      "COMPOSIO_API_KEY",
      "DAILY_API_KEY",
      "STT_API_KEY",
      "TTS_API_KEY",
    ] as const) {
      if (!process.env[key] && parsed[key]) {
        process.env[key] = parsed[key];
      }
    }
  } catch {
    // .env.local may not exist yet; ignore
  }
}

export async function persistRuntimeApiKeys(keys: {
  geminiApiKey?: string;
  composioApiKey?: string;
  dailyApiKey?: string;
  sttApiKey?: string;
  ttsApiKey?: string;
}): Promise<void> {
  let existing: Record<string, string> = {};
  try {
    const raw = await fs.readFile(ENV_LOCAL_FILE, "utf8");
    existing = parseEnvFile(raw);
  } catch {
    existing = {};
  }

  const envMap: Array<[string | undefined, "GEMINI_API_KEY" | "COMPOSIO_API_KEY" | "DAILY_API_KEY" | "STT_API_KEY" | "TTS_API_KEY"]> = [
    [keys.geminiApiKey, "GEMINI_API_KEY"],
    [keys.composioApiKey, "COMPOSIO_API_KEY"],
    [keys.dailyApiKey, "DAILY_API_KEY"],
    [keys.sttApiKey, "STT_API_KEY"],
    [keys.ttsApiKey, "TTS_API_KEY"],
  ];

  for (const [val, envName] of envMap) {
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (trimmed) {
        process.env[envName] = trimmed;
        existing[envName] = trimmed;
      } else {
        delete process.env[envName];
        delete existing[envName];
      }
    }
  }

  const lines = Object.entries(existing).map(([k, v]) => `${k}=${v}`);
  await fs.writeFile(ENV_LOCAL_FILE, lines.join("\n") + (lines.length ? "\n" : ""), "utf8");
}

function withDynamicKeyFlags(state: BoardState): BoardState {
  return {
    ...state,
    schedules: Array.isArray(state.schedules) ? state.schedules : [],
    vendors: Array.isArray(state.vendors) ? state.vendors : [],
    kpis: Array.isArray(state.kpis) ? state.kpis : [],
    auditLogs: Array.isArray(state.auditLogs) ? state.auditLogs : [],
    ideas: Array.isArray(state.ideas) ? state.ideas : [],
    settings: {
      ...state.settings,
      hasGeminiKey: Boolean(getRuntimeEnv("GEMINI_API_KEY")),
      hasComposioKey: Boolean(getRuntimeEnv("COMPOSIO_API_KEY")),
      hasDailyKey: Boolean(getRuntimeEnv("DAILY_API_KEY")),
      hasSttKey: Boolean(getRuntimeEnv("STT_API_KEY")),
      hasTtsKey: Boolean(getRuntimeEnv("TTS_API_KEY")),
    },
  };
}

function getSupabaseConfig(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return url && key ? { url, key } : null;
}

function getUpstashConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  return url && token ? { url, token } : null;
}

export function getStorageBackendName(): "supabase" | "upstash" | "local-file" {
  if (getSupabaseConfig()) return "supabase";
  if (getUpstashConfig()) return "upstash";
  return "local-file";
}

async function loadRawState(): Promise<BoardState | null> {
  const supa = getSupabaseConfig();
  if (supa) {
    try {
      const res = await fetch(
        `${supa.url}/rest/v1/board_state?id=eq.default&select=data`,
        {
          headers: {
            apikey: supa.key,
            Authorization: `Bearer ${supa.key}`,
          },
          cache: "no-store",
        }
      );
      if (res.ok) {
        const rows = (await res.json()) as Array<{ data?: BoardState }>;
        if (rows[0]?.data) return rows[0].data;
      }
    } catch {
      // Fall through to null so default state initializes
    }
    return null;
  }

  const upstash = getUpstashConfig();
  if (upstash) {
    try {
      const res = await fetch(`${upstash.url}/get/board_state`, {
        headers: { Authorization: `Bearer ${upstash.token}` },
        cache: "no-store",
      });
      if (res.ok) {
        const json = (await res.json()) as { result?: string | null };
        if (json.result) return JSON.parse(json.result) as BoardState;
      }
    } catch {
      return null;
    }
    return null;
  }

  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    return JSON.parse(raw) as BoardState;
  } catch {
    return null;
  }
}

async function saveRawState(state: BoardState): Promise<void> {
  const supa = getSupabaseConfig();
  if (supa) {
    const res = await fetch(`${supa.url}/rest/v1/board_state`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supa.key,
        Authorization: `Bearer ${supa.key}`,
        Prefer: "resolution=merge-duplicates",
      },
      body: JSON.stringify({
        id: "default",
        data: state,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!res.ok) {
      throw new Error(`Supabase state save failed (${res.status})`);
    }
    return;
  }

  const upstash = getUpstashConfig();
  if (upstash) {
    const res = await fetch(`${upstash.url}/set/board_state`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${upstash.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(JSON.stringify(state)),
    });
    if (!res.ok) {
      throw new Error(`Upstash state save failed (${res.status})`);
    }
    return;
  }

  await fs.writeFile(DATA_FILE, JSON.stringify(state, null, 2), "utf8");
}

export async function readBoardState(): Promise<BoardState> {
  await hydrateEnvFromLocalFile();

  const existing = await loadRawState();
  if (existing) {
    return withDynamicKeyFlags(existing);
  }
  const initial = withDynamicKeyFlags(createDefaultState());
  await saveRawState(initial);
  return initial;
}

export async function writeBoardState(state: BoardState): Promise<BoardState> {
  return withStoreLock(async () => {
    const normalized = withDynamicKeyFlags(state);
    await saveRawState(normalized);
    return normalized;
  });
}

export async function mutateBoardState(
  mutator: (state: BoardState) => BoardState | Promise<BoardState>
): Promise<BoardState> {
  return withStoreLock(async () => {
    await hydrateEnvFromLocalFile();
    const current = (await loadRawState()) ?? createDefaultState();
    const updated = withDynamicKeyFlags(await mutator(current));
    await saveRawState(updated);
    return updated;
  });
}

export async function addMessage(message: BoardMessage): Promise<BoardState> {
  return mutateBoardState((state) => ({
    ...state,
    messages: [...state.messages, message],
  }));
}

export async function addMessages(messages: BoardMessage[]): Promise<BoardState> {
  if (messages.length === 0) return readBoardState();
  return mutateBoardState((state) => ({
    ...state,
    messages: [...state.messages, ...messages],
  }));
}

export async function addProposals(proposals: ApprovalProposal[]): Promise<BoardState> {
  if (proposals.length === 0) return readBoardState();
  return mutateBoardState((state) => ({
    ...state,
    proposals: [...proposals, ...state.proposals],
  }));
}

export async function updateProposal(
  proposalId: string,
  patch: Partial<ApprovalProposal>
): Promise<{ state: BoardState; proposal?: ApprovalProposal }> {
  let updatedProposal: ApprovalProposal | undefined;
  const state = await mutateBoardState((curr) => ({
    ...curr,
    proposals: curr.proposals.map((p) => {
      if (p.id !== proposalId) return p;
      updatedProposal = { ...p, ...patch };
      return updatedProposal;
    }),
  }));
  return { state, proposal: updatedProposal };
}

export async function addExecutive(executive: Executive): Promise<BoardState> {
  return mutateBoardState((state) => ({
    ...state,
    executives: [...state.executives, executive],
  }));
}

export async function updateExecutive(
  executiveId: string,
  patch: Partial<
    Pick<
      Executive,
      | "allowedPlatforms"
      | "systemPrompt"
      | "title"
      | "description"
      | "name"
      | "telegramBotToken"
      | "telegramBotUsername"
      | "telegramChatId"
    >
  >
): Promise<{ state: BoardState; executive?: Executive }> {
  let updatedExec: Executive | undefined;
  const state = await mutateBoardState((curr) => ({
    ...curr,
    executives: curr.executives.map((exec) => {
      if (exec.id !== executiveId) return exec;
      updatedExec = { ...exec, ...patch };
      return updatedExec;
    }),
  }));
  return { state, executive: updatedExec };
}

export async function updateConnection(
  platformId: PlatformId,
  patch: Partial<PlatformConnection>
): Promise<{ state: BoardState; connection?: PlatformConnection }> {
  let updatedConn: PlatformConnection | undefined;
  const state = await mutateBoardState((curr) => ({
    ...curr,
    connections: curr.connections.map((conn) => {
      if (conn.id !== platformId) return conn;
      updatedConn = { ...conn, ...patch };
      return updatedConn;
    }),
  }));
  return { state, connection: updatedConn };
}

export async function updateSettings(
  patch: Partial<Pick<AppSettings, "companyName" | "founderName" | "pipecatServerUrl" | "businessContext" | "llmModel">>
): Promise<BoardState> {
  return mutateBoardState((curr) => ({
    ...curr,
    settings: {
      ...curr.settings,
      ...patch,
    },
  }));
}

export async function addSchedule(item: ScheduleItem): Promise<BoardState> {
  return mutateBoardState((curr) => ({
    ...curr,
    schedules: [item, ...(curr.schedules ?? [])],
  }));
}

export async function updateSchedule(
  id: string,
  patch: Partial<ScheduleItem>
): Promise<BoardState> {
  return mutateBoardState((curr) => ({
    ...curr,
    schedules: (curr.schedules ?? []).map((s) =>
      s.id === id ? { ...s, ...patch } : s
    ),
  }));
}

export async function deleteSchedule(id: string): Promise<BoardState> {
  return mutateBoardState((curr) => ({
    ...curr,
    schedules: (curr.schedules ?? []).filter((s) => s.id !== id),
  }));
}

export async function upsertVendor(vendor: VendorRecord): Promise<BoardState> {
  return mutateBoardState((curr) => {
    const existing = curr.vendors ?? [];
    const idx = existing.findIndex(
      (v) =>
        v.id === vendor.id ||
        v.name.toLowerCase() === vendor.name.toLowerCase()
    );
    const next = [...existing];
    if (idx >= 0) {
      next[idx] = { ...next[idx], ...vendor, id: next[idx].id };
    } else {
      next.unshift(vendor);
    }
    return { ...curr, vendors: next };
  });
}

export async function deleteVendor(id: string): Promise<BoardState> {
  return mutateBoardState((curr) => ({
    ...curr,
    vendors: (curr.vendors ?? []).filter((v) => v.id !== id),
  }));
}

export async function upsertKpi(kpi: KpiMetric): Promise<BoardState> {
  return mutateBoardState((curr) => {
    const existing = curr.kpis ?? [];
    const idx = existing.findIndex(
      (k) =>
        k.id === kpi.id ||
        k.label.toLowerCase() === kpi.label.toLowerCase()
    );
    const next = [...existing];
    if (idx >= 0) {
      next[idx] = { ...next[idx], ...kpi, id: next[idx].id };
    } else {
      next.unshift(kpi);
    }
    return { ...curr, kpis: next };
  });
}

export async function deleteKpi(id: string): Promise<BoardState> {
  return mutateBoardState((curr) => ({
    ...curr,
    kpis: (curr.kpis ?? []).filter((k) => k.id !== id),
  }));
}

export async function appendAuditLog(entry: AuditLogEntry): Promise<BoardState> {
  return mutateBoardState((curr) => ({
    ...curr,
    auditLogs: [entry, ...(curr.auditLogs ?? [])].slice(0, 200),
  }));
}

export async function addIdeas(items: IdeaSimulation[]): Promise<BoardState> {
  return mutateBoardState((curr) => ({
    ...curr,
    ideas: [...items, ...(curr.ideas ?? [])].slice(0, 50),
  }));
}

export async function deleteIdea(id: string): Promise<BoardState> {
  return mutateBoardState((curr) => ({
    ...curr,
    ideas: (curr.ideas ?? []).filter((item) => item.id !== id),
  }));
}
