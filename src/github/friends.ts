import type { IGitHubClient, GitHubIssue } from "./client.js";
import type { FriendEntry, FriendsData } from "../types.js";
import {
  FRIENDS_FILE,
  FRIENDS_FILE_VERSION,
  LABELS,
  MAILBOX_REPO,
} from "./mailbox.js";
import { RecipientNotFoundError } from "../errors.js";

export interface FriendRequestMeta {
  readonly version: number;
  readonly type: "friend-request";
  readonly sender: string;
  readonly timestamp: string;
}

export interface FriendRequestIssue {
  readonly issueNumber: number;
  readonly sender: string;
  readonly timestamp: string;
  readonly rawTitle: string;
}

const FRIEND_REQUEST_TITLE_PREFIX = "[buddy-mail:friend-request] from ";
const META_OPEN = "<!-- buddy-mail-meta";
const META_CLOSE = "-->";

// ---------- friends.json CRUD ----------

export async function loadFriends(
  client: IGitHubClient,
  owner: string,
): Promise<{ data: FriendsData; sha: string } | null> {
  const file = await client.getFileContent(owner, MAILBOX_REPO, FRIENDS_FILE);
  if (!file) return null;
  return { data: JSON.parse(file.content) as FriendsData, sha: file.sha };
}

export async function saveFriends(
  client: IGitHubClient,
  owner: string,
  data: FriendsData,
  sha: string | undefined,
  message: string,
): Promise<void> {
  await client.createOrUpdateFile(
    owner,
    MAILBOX_REPO,
    FRIENDS_FILE,
    JSON.stringify(data, null, 2),
    message,
    sha,
  );
}

export function upsertFriend(
  data: FriendsData,
  username: string,
  entry: FriendEntry,
): FriendsData {
  return {
    version: data.version || FRIENDS_FILE_VERSION,
    friends: {
      ...data.friends,
      [username]: entry,
    },
  };
}

export function removeFriend(
  data: FriendsData,
  username: string,
): FriendsData {
  const { [username]: _removed, ...rest } = data.friends;
  return {
    version: data.version || FRIENDS_FILE_VERSION,
    friends: rest,
  };
}

export function isMutualAccepted(
  selfFriends: FriendsData,
  targetFriends: FriendsData,
  self: string,
  target: string,
): boolean {
  return (
    selfFriends.friends[target]?.status === "accepted" &&
    targetFriends.friends[self]?.status === "accepted"
  );
}

// ---------- friend-request issue helpers ----------

export function buildFriendRequestTitle(sender: string): string {
  return `${FRIEND_REQUEST_TITLE_PREFIX}${sender}`;
}

export function buildFriendRequestBody(
  sender: string,
  buddyName: string,
  buddySpecies: string,
  buddyRarity: string,
  timestamp: string,
): string {
  const meta: FriendRequestMeta = {
    version: FRIENDS_FILE_VERSION,
    type: "friend-request",
    sender,
    timestamp,
  };
  return [
    "---",
    `🐧 ${buddyName} (${buddySpecies}・${buddyRarity}) 想和你成為 Buddy 好友！`,
    "",
    `接受請執行：/buddy-mail:accept-friend ${sender}`,
    `拒絕請執行：/buddy-mail:reject-friend ${sender}`,
    "",
    "---",
    META_OPEN,
    JSON.stringify(meta),
    META_CLOSE,
  ].join("\n");
}

export function parseFriendRequestMeta(
  body: string | null | undefined,
): FriendRequestMeta | null {
  if (!body) return null;
  const start = body.indexOf(META_OPEN);
  if (start === -1) return null;
  const end = body.indexOf(META_CLOSE, start + META_OPEN.length);
  if (end === -1) return null;
  const raw = body.slice(start + META_OPEN.length, end).trim();
  try {
    const parsed = JSON.parse(raw) as FriendRequestMeta;
    if (parsed.type !== "friend-request") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseSenderFromTitle(title: string): string | null {
  if (!title.startsWith(FRIEND_REQUEST_TITLE_PREFIX)) return null;
  return title.slice(FRIEND_REQUEST_TITLE_PREFIX.length).trim() || null;
}

export async function createFriendRequestIssue(
  client: IGitHubClient,
  target: string,
  sender: string,
  buddyName: string,
  buddySpecies: string,
  buddyRarity: string,
  timestamp: string,
): Promise<number> {
  const mailboxExists = await client.repoExists(target, MAILBOX_REPO);
  if (!mailboxExists) {
    throw new RecipientNotFoundError(target);
  }
  const title = buildFriendRequestTitle(sender);
  const body = buildFriendRequestBody(
    sender,
    buddyName,
    buddySpecies,
    buddyRarity,
    timestamp,
  );
  return client.createIssue(target, MAILBOX_REPO, title, body, [
    LABELS.BUDDY_MAIL,
    LABELS.FRIEND_REQUEST,
  ]);
}

export async function listFriendRequestIssues(
  client: IGitHubClient,
  owner: string,
): Promise<FriendRequestIssue[]> {
  const issues = await client.listIssues(owner, MAILBOX_REPO, {
    labels: [LABELS.FRIEND_REQUEST],
    state: "open",
    perPage: 50,
  });
  return issues
    .map((issue) => toFriendRequestIssue(issue))
    .filter((item): item is FriendRequestIssue => item !== null);
}

function toFriendRequestIssue(issue: GitHubIssue): FriendRequestIssue | null {
  const meta = parseFriendRequestMeta(issue.body);
  const sender = meta?.sender ?? parseSenderFromTitle(issue.title);
  if (!sender) return null;
  return {
    issueNumber: issue.number,
    sender,
    timestamp: meta?.timestamp ?? issue.created_at,
    rawTitle: issue.title,
  };
}

export async function findFriendRequestFrom(
  client: IGitHubClient,
  owner: string,
  sender: string,
): Promise<FriendRequestIssue | null> {
  const all = await listFriendRequestIssues(client, owner);
  return all.find((item) => item.sender === sender) ?? null;
}

export async function closeFriendRequestIssue(
  client: IGitHubClient,
  owner: string,
  issueNumber: number,
  extraLabels: string[] = [],
  comment?: string,
): Promise<void> {
  if (comment) {
    await client.createComment(owner, MAILBOX_REPO, issueNumber, comment);
  }
  if (extraLabels.length > 0) {
    await client.addLabels(owner, MAILBOX_REPO, issueNumber, extraLabels);
  }
  await client.updateIssue(owner, MAILBOX_REPO, issueNumber, {
    state: "closed",
  });
}
