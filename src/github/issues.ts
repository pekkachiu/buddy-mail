import type {
  IGitHubClient,
  GitHubIssue,
  GitHubComment,
} from "./client.js";
import type { InboxMessage, MessageComment, FullMessage } from "../types.js";
import { LABELS, MAILBOX_REPO } from "./mailbox.js";
import {
  IssuesDisabledError,
  RecipientNotFoundError,
} from "../errors.js";

export const MESSAGE_TITLE_PREFIX = "[buddy-mail] from ";
export const MESSAGE_VERSION = 1;
const META_OPEN = "<!-- buddy-mail-meta";
const META_CLOSE = "-->";
const MESSAGE_MARKER = "**訊息：**";
const PREVIEW_MAX = 80;

export interface MessageMeta {
  readonly version: number;
  readonly type: "message";
  readonly sender: string;
  readonly buddyName: string;
  readonly buddySpecies: string;
  readonly timestamp: string;
  readonly attachments: readonly string[];
}

export interface ListInboxOptions {
  readonly state?: "open" | "closed" | "all";
  readonly perPage?: number;
  readonly page?: number;
  readonly includeRead?: boolean;
  readonly since?: string;
}

// ---------- builders ----------

export function buildMessageTitle(sender: string): string {
  return `${MESSAGE_TITLE_PREFIX}${sender}`;
}

export function buildMessageBody(
  content: string,
  sender: string,
  buddyName: string,
  buddySpecies: string,
  buddyRarity: string,
  timestamp: string,
): string {
  const meta: MessageMeta = {
    version: MESSAGE_VERSION,
    type: "message",
    sender,
    buddyName,
    buddySpecies,
    timestamp,
    attachments: [],
  };
  return [
    "---",
    `🐧 ${buddyName} (${buddySpecies}・${buddyRarity}) 帶來了一封信`,
    "",
    MESSAGE_MARKER,
    content,
    "",
    "---",
    `_sent via buddy-mail v${MESSAGE_VERSION} • ${timestamp}_`,
    `_reply with: /buddy-mail:reply <issue_id> <訊息>_`,
    "",
    META_OPEN,
    JSON.stringify(meta),
    META_CLOSE,
  ].join("\n");
}

// ---------- parsers ----------

export function parseMessageMeta(
  body: string | null | undefined,
): MessageMeta | null {
  if (!body) return null;
  const start = body.indexOf(META_OPEN);
  if (start === -1) return null;
  const end = body.indexOf(META_CLOSE, start + META_OPEN.length);
  if (end === -1) return null;
  const raw = body.slice(start + META_OPEN.length, end).trim();
  try {
    const parsed = JSON.parse(raw) as MessageMeta;
    if (parsed.type !== "message") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseSenderFromMessageTitle(title: string): string | null {
  if (!title.startsWith(MESSAGE_TITLE_PREFIX)) return null;
  return title.slice(MESSAGE_TITLE_PREFIX.length).trim() || null;
}

/**
 * Extract the human-readable message content from a full issue body.
 * Falls back to the whole body if the marker is missing.
 */
export function extractMessageContent(body: string | null | undefined): string {
  if (!body) return "";
  const markerIdx = body.indexOf(MESSAGE_MARKER);
  if (markerIdx === -1) return stripMeta(body).trim();
  const afterMarker = body.slice(markerIdx + MESSAGE_MARKER.length);
  // Content ends at the next "---" footer line
  const endIdx = afterMarker.indexOf("\n---");
  const content = endIdx === -1 ? afterMarker : afterMarker.slice(0, endIdx);
  return content.trim();
}

function stripMeta(body: string): string {
  const start = body.indexOf(META_OPEN);
  if (start === -1) return body;
  const end = body.indexOf(META_CLOSE, start + META_OPEN.length);
  if (end === -1) return body;
  return body.slice(0, start) + body.slice(end + META_CLOSE.length);
}

export function buildPreview(content: string): string {
  const normalized = content.replace(/\s+/g, " ").trim();
  if (normalized.length <= PREVIEW_MAX) return normalized;
  return normalized.slice(0, PREVIEW_MAX - 1) + "…";
}

// ---------- label helpers ----------

function labelNames(labels: GitHubIssue["labels"]): string[] {
  return labels
    .map((l) => (typeof l === "string" ? l : l.name))
    .filter((name): name is string => typeof name === "string");
}

export function hasLabel(issue: GitHubIssue, label: string): boolean {
  return labelNames(issue.labels).includes(label);
}

export function isInboxMessageIssue(issue: GitHubIssue): boolean {
  const names = labelNames(issue.labels);
  return (
    names.includes(LABELS.BUDDY_MAIL) && !names.includes(LABELS.FRIEND_REQUEST)
  );
}

// ---------- issue CRUD ----------

export async function createMessageIssue(
  client: IGitHubClient,
  target: string,
  sender: string,
  buddyName: string,
  buddySpecies: string,
  buddyRarity: string,
  content: string,
  timestamp: string,
): Promise<number> {
  const exists = await client.repoExists(target, MAILBOX_REPO);
  if (!exists) {
    throw new RecipientNotFoundError(target);
  }
  const title = buildMessageTitle(sender);
  const body = buildMessageBody(
    content,
    sender,
    buddyName,
    buddySpecies,
    buddyRarity,
    timestamp,
  );
  try {
    return await client.createIssue(target, MAILBOX_REPO, title, body, [
      LABELS.BUDDY_MAIL,
    ]);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/issues.*disabled/i.test(message) || /410/.test(message)) {
      throw new IssuesDisabledError(target);
    }
    throw error;
  }
}

export async function listInboxIssues(
  client: IGitHubClient,
  owner: string,
  options: ListInboxOptions = {},
): Promise<GitHubIssue[]> {
  const issues = await client.listIssues(owner, MAILBOX_REPO, {
    labels: [LABELS.BUDDY_MAIL],
    state: options.state ?? "open",
    perPage: options.perPage ?? 20,
    page: options.page ?? 1,
    since: options.since,
  });
  return issues.filter((issue) => {
    if (!isInboxMessageIssue(issue)) return false;
    if (!options.includeRead && hasLabel(issue, LABELS.READ)) return false;
    return true;
  });
}

export function toInboxMessage(issue: GitHubIssue): InboxMessage {
  const meta = parseMessageMeta(issue.body);
  const sender =
    meta?.sender ??
    parseSenderFromMessageTitle(issue.title) ??
    issue.user?.login ??
    "unknown";
  const content = extractMessageContent(issue.body);
  return {
    issueNumber: issue.number,
    sender,
    timestamp: meta?.timestamp ?? issue.created_at,
    preview: buildPreview(content),
    isRead: hasLabel(issue, LABELS.READ),
  };
}

export async function fetchFullMessage(
  client: IGitHubClient,
  owner: string,
  issueNumber: number,
): Promise<FullMessage> {
  const issue = await client.getIssue(owner, MAILBOX_REPO, issueNumber);
  const comments = await client.listComments(owner, MAILBOX_REPO, issueNumber);
  const meta = parseMessageMeta(issue.body);
  const sender =
    meta?.sender ??
    parseSenderFromMessageTitle(issue.title) ??
    issue.user?.login ??
    "unknown";
  return {
    issueNumber: issue.number,
    sender,
    buddyName: meta?.buddyName ?? "",
    buddySpecies: meta?.buddySpecies ?? "",
    timestamp: meta?.timestamp ?? issue.created_at,
    body: extractMessageContent(issue.body),
    comments: comments.map(toMessageComment),
  };
}

function toMessageComment(c: GitHubComment): MessageComment {
  return {
    author: c.user?.login ?? "unknown",
    body: c.body ?? "",
    timestamp: c.created_at,
  };
}

export async function markIssueRead(
  client: IGitHubClient,
  owner: string,
  issueNumber: number,
): Promise<void> {
  await client.addLabels(owner, MAILBOX_REPO, issueNumber, [LABELS.READ]);
}

export async function replyToIssue(
  client: IGitHubClient,
  owner: string,
  issueNumber: number,
  content: string,
  sender: string,
  buddyName: string,
  buddySpecies: string,
  timestamp: string,
): Promise<void> {
  const body = buildReplyBody(
    content,
    sender,
    buddyName,
    buddySpecies,
    timestamp,
  );
  await client.createComment(owner, MAILBOX_REPO, issueNumber, body);
  await client.addLabels(owner, MAILBOX_REPO, issueNumber, [LABELS.REPLIED]);
}

export function buildReplyBody(
  content: string,
  sender: string,
  buddyName: string,
  buddySpecies: string,
  timestamp: string,
): string {
  const meta: MessageMeta = {
    version: MESSAGE_VERSION,
    type: "message",
    sender,
    buddyName,
    buddySpecies,
    timestamp,
    attachments: [],
  };
  return [
    `🐧 ${buddyName} 回信（from ${sender}）`,
    "",
    content,
    "",
    "---",
    `_sent via buddy-mail v${MESSAGE_VERSION} • ${timestamp}_`,
    "",
    META_OPEN,
    JSON.stringify(meta),
    META_CLOSE,
  ].join("\n");
}
