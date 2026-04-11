import type { IGitHubClient } from "./client.js";
import type { FriendsData } from "../types.js";

export const MAILBOX_REPO = "buddy-mailbox";
export const FRIENDS_FILE = "friends.json";
export const FRIENDS_FILE_VERSION = 1;
export const MAILBOX_DESCRIPTION =
  "buddy-mail mailbox — messages and friend requests arrive here";

export const LABELS = {
  BUDDY_MAIL: "buddy-mail",
  FRIEND_REQUEST: "friend-request",
  READ: "read",
  REPLIED: "replied",
  REJECTED: "rejected",
} as const;

export interface EnsureMailboxResult {
  readonly created: boolean;
}

export function createEmptyFriends(): FriendsData {
  return { version: FRIENDS_FILE_VERSION, friends: {} };
}

export async function ensureMailboxRepo(
  client: IGitHubClient,
  owner: string,
): Promise<EnsureMailboxResult> {
  const exists = await client.repoExists(owner, MAILBOX_REPO);
  if (exists) {
    return { created: false };
  }
  await client.createRepo(MAILBOX_REPO, MAILBOX_DESCRIPTION);
  return { created: true };
}

export async function ensureFriendsFile(
  client: IGitHubClient,
  owner: string,
): Promise<FriendsData> {
  const existing = await client.getFileContent(owner, MAILBOX_REPO, FRIENDS_FILE);
  if (existing) {
    return JSON.parse(existing.content) as FriendsData;
  }
  const empty = createEmptyFriends();
  await client.createOrUpdateFile(
    owner,
    MAILBOX_REPO,
    FRIENDS_FILE,
    JSON.stringify(empty, null, 2),
    "chore: initialize friends.json",
  );
  return empty;
}
