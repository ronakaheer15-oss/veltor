import { autoGenerateMediaForProposals } from "./geminiMedia";
import { getRuntimeEnv, updateProposal } from "./store";
import type { ApprovalProposal, PlatformConnection, PlatformId } from "./types";

const COMPOSIO_V3_BASE = "https://backend.composio.dev/api/v3";
const COMPOSIO_MCP_URL = "https://connect.composio.dev/mcp";

export interface ComposioConnectResult {
  mode: "live";
  connected: boolean;
  redirectUrl?: string;
  connectedAccountId?: string;
  message: string;
}

export interface ComposioExecutionResult {
  success: boolean;
  mode: "live";
  output: string;
  raw?: unknown;
}

interface ComposioV3Account {
  id?: string;
  status?: string;
  toolkit?: { slug?: string };
  appName?: string;
  appUniqueId?: string;
}

interface McpToolkitResult {
  toolkit?: string;
  status?: string;
  redirect_url?: string;
  accounts?: Array<{ id?: string; status?: string; is_default?: boolean }>;
}

function isConsumerKey(apiKey: string): boolean {
  return apiKey.trim().startsWith("ck_");
}

async function callComposioMcpTool<T = unknown>(
  apiKey: string,
  toolName: string,
  args: Record<string, unknown>
): Promise<T> {
  const res = await fetch(COMPOSIO_MCP_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "x-consumer-api-key": apiKey.trim(),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now(),
      method: "tools/call",
      params: {
        name: toolName,
        arguments: args,
      },
    }),
    cache: "no-store",
  });

  const rawText = await res.text();
  if (!res.ok) {
    throw new Error(`Composio Connect MCP error (${res.status}): ${rawText.slice(0, 200)}`);
  }

  const dataLine = rawText.split(/\r?\n/).find((l) => l.startsWith("data: "));
  const rpcPayload = JSON.parse(dataLine ? dataLine.slice(6) : rawText) as {
    error?: { message?: string };
    result?: {
      isError?: boolean;
      content?: Array<{ type?: string; text?: string }>;
    };
  };

  if (rpcPayload.error?.message) {
    throw new Error(rpcPayload.error.message);
  }

  const text = rpcPayload.result?.content?.[0]?.text ?? "{}";
  const parsed = JSON.parse(text) as T;
  return parsed;
}

function matchPlatformSlug(item: ComposioV3Account, composioAppName: string): boolean {
  const target = composioAppName.toLowerCase();
  const slug = (item.toolkit?.slug ?? item.appName ?? item.appUniqueId ?? "").toLowerCase();
  return slug === target || slug.includes(target);
}

export async function listComposioConnectedAccounts(): Promise<ComposioV3Account[]> {
  const apiKey = getRuntimeEnv("COMPOSIO_API_KEY");
  if (!apiKey) return [];

  if (isConsumerKey(apiKey)) {
    const res = await callComposioMcpTool<{
      successful?: boolean;
      data?: { results?: Record<string, McpToolkitResult> };
      error?: string | null;
    }>(apiKey, "COMPOSIO_MANAGE_CONNECTIONS", {
      toolkits: [
        { name: "gmail", action: "list" },
        { name: "instagram", action: "list" },
        { name: "youtube", action: "list" },
        { name: "slack", action: "list" },
        { name: "notion", action: "list" },
        { name: "googlecalendar", action: "list" },
        { name: "googledrive", action: "list" },
      ],
    });

    const results = res.data?.results ?? {};
    const items: ComposioV3Account[] = [];
    for (const [slug, entry] of Object.entries(results)) {
      const activeAccts = (entry.accounts ?? []).filter(
        (a) => String(a.status ?? "").toUpperCase() === "ACTIVE"
      );
      const preferredAcct =
        activeAccts.find((a) => (a as { alias?: string }).alias?.toLowerCase() === "veltor") ??
        activeAccts.find((a) => a.is_default) ??
        activeAccts[0];
      if (String(entry.status ?? "").toUpperCase() === "ACTIVE" || preferredAcct) {
        items.push({
          id: preferredAcct?.id,
          status: "ACTIVE",
          toolkit: { slug },
        });
      }
    }
    return items;
  }

  const res = await fetch(`${COMPOSIO_V3_BASE}/connected_accounts`, {
    method: "GET",
    headers: { "x-api-key": apiKey },
    cache: "no-store",
  });

  const data = (await res.json()) as {
    items?: ComposioV3Account[];
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new Error(data.error?.message ?? `Composio API error (${res.status})`);
  }

  return Array.isArray(data.items) ? data.items : [];
}

export async function syncAllFromComposio(
  connections: PlatformConnection[]
): Promise<PlatformConnection[]> {
  const items = await listComposioConnectedAccounts();
  const now = new Date().toISOString();

  return connections.map((conn) => {
    const active = items.find(
      (item) =>
        matchPlatformSlug(item, conn.composioAppName) &&
        String(item.status ?? "").toUpperCase() === "ACTIVE"
    );
    if (active) {
      return {
        ...conn,
        connected: true,
        connectedAccountId: active.id ?? conn.connectedAccountId,
        lastSyncedAt: now,
      };
    }
    return {
      ...conn,
      connected: false,
      connectedAccountId: undefined,
    };
  });
}

export async function initiatePlatformConnection(
  platformId: PlatformId,
  composioAppName: string,
  redirectBaseUrl?: string
): Promise<ComposioConnectResult> {
  const apiKey = getRuntimeEnv("COMPOSIO_API_KEY");
  if (!apiKey) {
    throw new Error(
      `COMPOSIO_API_KEY is not configured. Add your Composio API key in Settings to connect ${platformId}.`
    );
  }

  // First check if this app is already connected in the user's Composio account
  const existing = await listComposioConnectedAccounts();
  const alreadyActive = existing.find(
    (item) =>
      matchPlatformSlug(item, composioAppName) &&
      String(item.status ?? "").toUpperCase() === "ACTIVE"
  );
  if (alreadyActive) {
    return {
      mode: "live",
      connected: true,
      connectedAccountId: alreadyActive.id,
      message: `${platformId} is already connected in Composio.`,
    };
  }

  if (isConsumerKey(apiKey)) {
    const res = await callComposioMcpTool<{
      successful?: boolean;
      data?: { results?: Record<string, McpToolkitResult> };
      error?: string | null;
    }>(apiKey, "COMPOSIO_MANAGE_CONNECTIONS", {
      toolkits: [{ name: composioAppName, action: "add" }],
    });

    const entry = res.data?.results?.[composioAppName];
    const redirectUrl = entry?.redirect_url;
    const activeAcct = entry?.accounts?.find(
      (a) => String(a.status ?? "").toUpperCase() === "ACTIVE"
    );

    if (!redirectUrl && !activeAcct) {
      throw new Error(
        res.error || `Could not initiate ${platformId} connection via Composio Connect.`
      );
    }

    return {
      mode: "live",
      connected: Boolean(activeAcct) && !redirectUrl,
      redirectUrl,
      connectedAccountId: activeAcct?.id,
      message: redirectUrl
        ? `Complete OAuth authorization for ${platformId} via Composio.`
        : `Connected ${platformId} via Composio.`,
    };
  }

  const redirectUri = redirectBaseUrl
    ? `${redirectBaseUrl.replace(/\/$/, "")}/?connected=${platformId}`
    : undefined;

  const cfgRes = await fetch(
    `${COMPOSIO_V3_BASE}/auth_configs?toolkit_slug=${encodeURIComponent(composioAppName)}`,
    {
      method: "GET",
      headers: { "x-api-key": apiKey },
      cache: "no-store",
    }
  );
  const cfgData = (await cfgRes.json()) as {
    items?: Array<{ id?: string }>;
    error?: { message?: string };
  };

  if (!cfgRes.ok) {
    throw new Error(
      cfgData.error?.message ?? `Failed to query Composio auth configs (${cfgRes.status}).`
    );
  }

  const authConfigId = cfgData.items?.[0]?.id;
  if (!authConfigId) {
    throw new Error(
      `No Auth Config found in Composio for "${composioAppName}". Create/enable it in app.composio.dev first.`
    );
  }

  const initRes = await fetch(`${COMPOSIO_V3_BASE}/connected_accounts`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
    },
    body: JSON.stringify({
      auth_config: { id: authConfigId },
      connection: {
        user_id: "default",
        ...(redirectUri ? { callback_url: redirectUri } : {}),
      },
    }),
  });

  const initData = (await initRes.json()) as {
    id?: string;
    redirect_url?: string;
    redirectUrl?: string;
    error?: { message?: string };
  };

  if (!initRes.ok) {
    throw new Error(
      initData.error?.message ?? `Composio OAuth initiation failed (${initRes.status}).`
    );
  }

  const redirectUrl = initData.redirect_url ?? initData.redirectUrl;

  return {
    mode: "live",
    connected: !redirectUrl,
    redirectUrl,
    connectedAccountId: initData.id,
    message: redirectUrl
      ? `Complete OAuth authorization for ${platformId} via Composio.`
      : `Connected ${platformId} via Composio.`,
  };
}

export async function syncPlatformConnection(
  platformId: PlatformId,
  composioAppName: string
): Promise<ComposioConnectResult> {
  const apiKey = getRuntimeEnv("COMPOSIO_API_KEY");
  if (!apiKey) {
    throw new Error(
      `COMPOSIO_API_KEY is not configured. Add your Composio API key in Settings to sync ${platformId}.`
    );
  }

  const items = await listComposioConnectedAccounts();
  const active = items.find(
    (item) =>
      matchPlatformSlug(item, composioAppName) &&
      String(item.status ?? "").toUpperCase() === "ACTIVE"
  );

  if (active) {
    return {
      mode: "live",
      connected: true,
      connectedAccountId: active.id,
      message: `Synced ${platformId} (ACTIVE) from Composio.`,
    };
  }

  return {
    mode: "live",
    connected: false,
    message: `No active Composio connection found for ${platformId}.`,
  };
}

async function resolveComposioToolAndPayload(
  apiKey: string,
  proposal: ApprovalProposal,
  connection: PlatformConnection,
  opts?: { baseUrl?: string }
): Promise<Array<{ toolSlug: string; args: Record<string, unknown> }>> {
  const action = proposal.actionName.trim().toUpperCase();
  const payload = { ...proposal.payload };

  // Notion: normalize NOTION_CREATE_PAGE -> NOTION_CREATE_NOTION_PAGE + auto-resolve parent_id
  if (action === "NOTION_CREATE_PAGE" || action === "NOTION_CREATE_NOTION_PAGE") {
    const title = String(payload.title ?? proposal.title ?? "Boardroom Note");
    const markdown = String(payload.markdown ?? payload.content ?? proposal.summary ?? "");
    let parentId = typeof payload.parent_id === "string" ? payload.parent_id.trim() : "";

    if (!parentId && isConsumerKey(apiKey)) {
      const searchRes = await callComposioMcpTool<{
        successful?: boolean;
        data?: {
          results?: Array<{
            response?: { data?: { results?: Array<{ id?: string }> } };
          }>;
        };
      }>(apiKey, "COMPOSIO_MULTI_EXECUTE_TOOL", {
        tools: [{ tool_slug: "NOTION_SEARCH_NOTION_PAGE", arguments: { query: "" } }],
        sync_response_to_workbench: false,
      });
      const pages = searchRes.data?.results?.[0]?.response?.data?.results ?? [];
      parentId = pages[0]?.id ?? "";
    }

    if (!parentId) {
      throw new Error(
        "No Notion parent page found. Share at least one page with your Notion integration in Composio, or add parent_id to the payload."
      );
    }

    return [
      {
        toolSlug: "NOTION_CREATE_NOTION_PAGE",
        args: { parent_id: parentId, title, markdown },
      },
    ];
  }

  // Slack: normalize SLACK_SENDS_A_MESSAGE_TO_A_SLACK_CHANNEL -> SLACK_SEND_MESSAGE
  if (action === "SLACK_SENDS_A_MESSAGE_TO_A_SLACK_CHANNEL" || action === "SLACK_SEND_MESSAGE") {
    return [
      {
        toolSlug: "SLACK_SEND_MESSAGE",
        args: {
          channel: String(payload.channel ?? "#general"),
          markdown_text: String(payload.markdown_text ?? payload.text ?? proposal.summary ?? ""),
        },
      },
    ];
  }

async function uploadProposalMediaToGoogleDrive(
  apiKey: string,
  proposal: ApprovalProposal,
  requestBaseUrl?: string
): Promise<{ url: string; isVideo: boolean } | null> {
  let activeProposal = proposal;
  let rawUrl = activeProposal.payload?.generated_media_url;

  if (typeof rawUrl !== "string" || !rawUrl.startsWith("data:")) {
    try {
      const [generated] = await autoGenerateMediaForProposals([activeProposal]);
      if (
        generated &&
        typeof generated.payload?.generated_media_url === "string" &&
        generated.payload.generated_media_url.startsWith("data:")
      ) {
        activeProposal = generated;
        rawUrl = generated.payload.generated_media_url;
        await updateProposal(activeProposal.id, { payload: activeProposal.payload });
      }
    } catch {
      // Ignore on-the-fly generation errors and check below
    }
  }

  if (typeof rawUrl !== "string" || !rawUrl.startsWith("data:")) {
    return null;
  }

  const match = /^data:([^;]+);base64,/.exec(rawUrl);
  const mimeType = match?.[1] || "image/png";
  const isVideo =
    activeProposal.payload?.generated_media_kind === "reel" ||
    mimeType.startsWith("video/");
  const ext = isVideo ? "mp4" : mimeType.includes("jpeg") ? "jpg" : "png";

  const baseUrl = (
    process.env.PUBLIC_APP_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    requestBaseUrl ||
    ""
  ).replace(/\/+$/, "");

  if (!baseUrl) {
    return null;
  }

  const publicAppMediaUrl = `${baseUrl}/api/media/proposal/${encodeURIComponent(activeProposal.id)}`;

  if (isConsumerKey(apiKey)) {
    try {
      const uploadRes = await callComposioMcpTool<{
        data?: {
          results?: Array<{
            error?: string | null;
            response?: {
              id?: string;
              data?: { id?: string; file?: { id?: string } };
            };
          }>;
        };
      }>(apiKey, "COMPOSIO_MULTI_EXECUTE_TOOL", {
        tools: [
          {
            tool_slug: "GOOGLEDRIVE_UPLOAD_FROM_URL",
            arguments: {
              name: `veltor-${activeProposal.id}.${ext}`,
              mime_type: mimeType,
              source_url: publicAppMediaUrl,
              supports_all_drives: true,
            },
          },
        ],
        sync_response_to_workbench: false,
      });

      const first = uploadRes.data?.results?.[0];
      const fileId =
        first?.response?.data?.id ??
        first?.response?.data?.file?.id ??
        first?.response?.id;

      if (fileId) {
        await callComposioMcpTool(apiKey, "COMPOSIO_MULTI_EXECUTE_TOOL", {
          tools: [
            {
              tool_slug: "GOOGLEDRIVE_CREATE_PERMISSION",
              arguments: {
                file_id: fileId,
                type: "anyone",
                role: "reader",
                supports_all_drives: true,
              },
            },
          ],
          sync_response_to_workbench: false,
        });

        // For images, lh3.googleusercontent.com serves direct 200 OK bytes without redirects for Meta Graph API.
        // For Reels/MP4 videos, publicAppMediaUrl serves direct video/mp4 bytes without Drive interstitials.
        const directUrl = isVideo
          ? publicAppMediaUrl
          : `https://lh3.googleusercontent.com/d/${fileId}`;

        return {
          url: directUrl,
          isVideo,
        };
      }
    } catch {
      // Fall back to direct public Render media URL if Drive upload fails
    }
  }

  return { url: publicAppMediaUrl, isVideo };
}

// Instagram: auto-resolve ig_user_id and run 2-step media container -> publish
  if (
    action === "INSTAGRAM_CREATE_POST" ||
    action === "INSTAGRAM_POST_IG_USER_MEDIA" ||
    action === "INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH"
  ) {
    let igUserId = typeof payload.ig_user_id === "string" ? payload.ig_user_id.trim() : "";
    if (!igUserId && isConsumerKey(apiKey)) {
      const connRes = await callComposioMcpTool<{
        data?: {
          results?: Record<
            string,
            { accounts?: Array<{ id?: string; alias?: string; is_default?: boolean; user_info?: { id?: string } }> }
          >;
        };
      }>(apiKey, "COMPOSIO_MANAGE_CONNECTIONS", {
        toolkits: [{ name: "instagram", action: "list" }],
      });
      const igAccounts = connRes.data?.results?.instagram?.accounts ?? [];
      const veltorAcct =
        igAccounts.find((a) => a.alias?.toLowerCase() === "veltor") ??
        igAccounts.find((a) => a.is_default) ??
        igAccounts[0];
      igUserId = veltorAcct?.user_info?.id ?? "";
    }

    if (!igUserId) {
      throw new Error("Could not resolve Instagram ig_user_id from your connected account.");
    }

    if (typeof payload.creation_id === "string" && payload.creation_id.trim()) {
      return [
        {
          toolSlug: "INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH",
          args: { ig_user_id: igUserId, creation_id: payload.creation_id.trim() },
        },
      ];
    }

    let imageUrl = String(payload.image_url ?? payload.media_url ?? "").trim();
    let videoUrl = String(payload.video_url ?? "").trim();
    if (!imageUrl && !videoUrl) {
      const uploaded = await uploadProposalMediaToGoogleDrive(
        apiKey,
        proposal,
        opts?.baseUrl
      );
      if (uploaded) {
        if (uploaded.isVideo) {
          videoUrl = uploaded.url;
        } else {
          imageUrl = uploaded.url;
        }
      }
    }
    if (!imageUrl && !videoUrl) {
      throw new Error(
        "Instagram requires a public image_url or video_url in the payload to create & publish a post."
      );
    }

    if (isConsumerKey(apiKey)) {
      const mediaArgs: Record<string, unknown> = {
        ig_user_id: igUserId,
        caption: String(payload.caption ?? proposal.summary ?? ""),
      };
      if (imageUrl) mediaArgs.image_url = imageUrl;
      if (videoUrl) {
        mediaArgs.video_url = videoUrl;
        mediaArgs.media_type = "REELS";
      }

      const step1 = await callComposioMcpTool<{
        successful?: boolean;
        data?: {
          results?: Array<{
            error?: string | null;
            response?: { data?: { id?: string } };
          }>;
        };
      }>(apiKey, "COMPOSIO_MULTI_EXECUTE_TOOL", {
        tools: [
          {
            tool_slug: "INSTAGRAM_POST_IG_USER_MEDIA",
            arguments: mediaArgs,
            ...(connection.connectedAccountId ? { account: connection.connectedAccountId } : {}),
          },
        ],
        sync_response_to_workbench: false,
      });

      const first = step1.data?.results?.[0];
      const creationId = first?.response?.data?.id;
      if (!creationId) {
        throw new Error(
          String(first?.error ?? "Instagram failed to create media container (check that image_url is a valid public URL).")
        );
      }

      return [
        {
          toolSlug: "INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH",
          args: { ig_user_id: igUserId, creation_id: creationId },
        },
      ];
    }
  }

  return [{ toolSlug: proposal.actionName, args: payload }];
}

async function resolveLiveAccountId(
  apiKey: string,
  composioAppName: string,
  fallbackId?: string
): Promise<string | undefined> {
  if (!isConsumerKey(apiKey)) return fallbackId;
  try {
    const connRes = await callComposioMcpTool<{
      data?: {
        results?: Record<
          string,
          {
            accounts?: Array<{
              id?: string;
              alias?: string;
              status?: string;
              is_default?: boolean;
            }>;
          }
        >;
      };
    }>(apiKey, "COMPOSIO_MANAGE_CONNECTIONS", {
      toolkits: [{ name: composioAppName, action: "list" }],
    });
    const activeAccts = (connRes.data?.results?.[composioAppName]?.accounts ?? []).filter(
      (a) => String(a.status ?? "").toUpperCase() === "ACTIVE"
    );
    const preferred =
      activeAccts.find((a) => a.alias?.toLowerCase() === "veltor") ??
      activeAccts.find((a) => a.is_default) ??
      activeAccts[0];
    return preferred?.id ?? fallbackId;
  } catch {
    return fallbackId;
  }
}

export async function readComposioLiveContext(
  connections: PlatformConnection[],
  message: string
): Promise<string> {
  const apiKey = getRuntimeEnv("COMPOSIO_API_KEY");
  if (!apiKey || !isConsumerKey(apiKey)) return "";

  const lower = message.toLowerCase();
  const isBriefing = /\b(brief|briefing|summary|status|inbox|check|update|sync|audit|today|recent|follow|reply|replies)\b/i.test(
    lower
  );

  const connectedSet = new Set(
    connections.filter((c) => c.connected).map((c) => c.id)
  );
  const toolsToRun: Array<{ tool_slug: string; arguments: Record<string, unknown> }> = [];

  if (connectedSet.has("gmail") && (isBriefing || /\b(gmail|email|mail|supplier|reply|inbox)\b/i.test(lower))) {
    toolsToRun.push({ tool_slug: "GMAIL_FETCH_EMAILS", arguments: { max_results: 5 } });
  }
  if (connectedSet.has("slack") && (isBriefing || /\b(slack|channel|team|message)\b/i.test(lower))) {
    toolsToRun.push({ tool_slug: "SLACK_LIST_ALL_CHANNELS", arguments: { limit: 10 } });
  }
  if (connectedSet.has("notion") && (isBriefing || /\b(notion|doc|page|checklist|sop)\b/i.test(lower))) {
    toolsToRun.push({ tool_slug: "NOTION_SEARCH_NOTION_PAGE", arguments: { query: "", page_size: 5 } });
  }
  if (connectedSet.has("calendar") && (isBriefing || /\b(calendar|meeting|schedule|call|event)\b/i.test(lower))) {
    toolsToRun.push({ tool_slug: "GOOGLECALENDAR_FIND_EVENT", arguments: { max_results: 5 } });
  }

  if (toolsToRun.length === 0) return "";

  try {
    const res = await callComposioMcpTool<{
      successful?: boolean;
      data?: { results?: Array<{ tool_slug?: string; error?: string | null; response?: unknown }> };
    }>(apiKey, "COMPOSIO_MULTI_EXECUTE_TOOL", {
      tools: toolsToRun,
      sync_response_to_workbench: false,
      thought: "Reading live workspace context from connected Composio apps.",
    });

    const parts: string[] = [];
    for (const item of res.data?.results ?? []) {
      if (item.error) continue;
      const snippet = JSON.stringify(item.response ?? {}).slice(0, 1200);
      parts.push(`[${item.tool_slug ?? "COMPOSIO_READ"}]: ${snippet}`);
    }
    return parts.join("\n");
  } catch {
    return "";
  }
}

export async function executeProposalAction(
  proposal: ApprovalProposal,
  connectionOrList?: PlatformConnection | PlatformConnection[],
  opts?: { baseUrl?: string }
): Promise<ComposioExecutionResult> {
  const connection = Array.isArray(connectionOrList)
    ? connectionOrList.find((c) => c.id === proposal.platform)
    : connectionOrList;

  const apiKey = getRuntimeEnv("COMPOSIO_API_KEY");
  if (!apiKey) {
    return {
      success: false,
      mode: "live",
      output: "COMPOSIO_API_KEY is not configured in Settings.",
    };
  }

  if (!connection?.connected) {
    return {
      success: false,
      mode: "live",
      output: `${proposal.platform} is not connected in Composio. Connect it in the Connections tab first.`,
    };
  }

  try {
    const liveAccountId = await resolveLiveAccountId(
      apiKey,
      connection.composioAppName,
      connection.connectedAccountId
    );
    const effectiveConnection = {
      ...connection,
      connectedAccountId: liveAccountId,
    };
    const steps = await resolveComposioToolAndPayload(
      apiKey,
      proposal,
      effectiveConnection,
      opts
    );

    if (isConsumerKey(apiKey)) {
      const mcpRes = await callComposioMcpTool<{
        successful?: boolean;
        data?: { results?: Array<{ error?: string | null; response?: unknown }> };
        error?: string | null;
      }>(apiKey, "COMPOSIO_MULTI_EXECUTE_TOOL", {
        tools: steps.map((s) => ({
          tool_slug: s.toolSlug,
          arguments: s.args,
          ...(liveAccountId ? { account: liveAccountId } : {}),
        })),
        sync_response_to_workbench: false,
        thought: `Executing founder-approved ${steps[0]?.toolSlug ?? proposal.actionName} for ${proposal.executiveRole}.`,
      });

      const first = mcpRes.data?.results?.[0];
      if (mcpRes.successful === false || first?.error || mcpRes.error) {
        return {
          success: false,
          mode: "live",
          output: String(first?.error ?? mcpRes.error ?? "Composio execution failed."),
          raw: mcpRes,
        };
      }

      return {
        success: true,
        mode: "live",
        output: `Executed ${proposal.actionName} via Composio Connect (${proposal.platform}).`,
        raw: mcpRes,
      };
    }

    const res = await fetch(
      `${COMPOSIO_V3_BASE}/tools/execute/${encodeURIComponent(proposal.actionName)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
        },
        body: JSON.stringify({
          user_id: "default",
          ...(connection.connectedAccountId
            ? { connected_account_id: connection.connectedAccountId }
            : {}),
          arguments: proposal.payload,
        }),
      }
    );

    const data = (await res.json()) as {
      successful?: boolean;
      data?: unknown;
      error?: string | { message?: string };
    };

    if (!res.ok || data.successful === false) {
      const errMsg =
        typeof data.error === "string"
          ? data.error
          : data.error?.message ?? `Composio execution failed (${res.status})`;
      return {
        success: false,
        mode: "live",
        output: errMsg,
        raw: data,
      };
    }

    return {
      success: true,
      mode: "live",
      output: `Executed ${proposal.actionName} via Composio (${proposal.platform}).`,
      raw: data,
    };
  } catch (err) {
    return {
      success: false,
      mode: "live",
      output: err instanceof Error ? err.message : "Composio execution failed.",
    };
  }
}
