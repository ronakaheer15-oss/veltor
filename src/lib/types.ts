export type PlatformId =
  | "gmail"
  | "instagram"
  | "youtube"
  | "slack"
  | "notion"
  | "calendar";

export interface Executive {
  id: string;
  role: string;
  title: string;
  name: string;
  avatarColor: string;
  description: string;
  systemPrompt: string;
  allowedPlatforms: PlatformId[];
  isCustom?: boolean;
  telegramBotToken?: string;
  telegramBotUsername?: string;
  telegramChatId?: string;
}

export type ApprovalStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "executed"
  | "failed";

export interface ApprovalProposal {
  id: string;
  executiveId: string;
  executiveRole: string;
  executiveName: string;
  platform: PlatformId;
  actionName: string;
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  reasoning: string;
  status: ApprovalStatus;
  createdAt: string;
  decidedAt?: string;
  executionResult?: string;
}

export interface BoardAttachment {
  name: string;
  mimeType: string;
  dataUrl: string;
}

export interface BoardMessage {
  id: string;
  channel: "boardroom" | string;
  senderType: "founder" | "executive" | "system";
  executiveId?: string;
  executiveRole?: string;
  executiveName?: string;
  content: string;
  attachments?: BoardAttachment[];
  proposalIds?: string[];
  timestamp: string;
}

export interface PlatformConnection {
  id: PlatformId;
  name: string;
  description: string;
  composioAppName: string;
  connected: boolean;
  connectedAccountId?: string;
  lastSyncedAt?: string;
}

export interface AppSettings {
  companyName: string;
  founderName: string;
  businessContext?: string;
  llmModel: string;
  hasGeminiKey: boolean;
  hasComposioKey: boolean;
}

export interface BoardState {
  settings: AppSettings;
  executives: Executive[];
  proposals: ApprovalProposal[];
  messages: BoardMessage[];
  connections: PlatformConnection[];
}
