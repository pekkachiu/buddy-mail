import { z } from "zod";
import {
  createFriendRequestIssue,
  loadFriends,
  saveFriends,
  upsertFriend,
} from "../github/friends.js";
import { ensureFriendsFile } from "../github/mailbox.js";
import { BuddyMailError } from "../errors.js";
import type { ToolContext } from "./context.js";

export const addFriendInputSchema = {
  username: z.string().min(1).describe("要加為好友的 GitHub username"),
};

export interface AddFriendArgs {
  readonly username: string;
}

export async function runAddFriend(
  ctx: ToolContext,
  args: AddFriendArgs,
): Promise<string> {
  const target = args.username.trim();
  if (target === ctx.config.username) {
    throw new BuddyMailError(
      "不能把自己加為好友喔",
      "INVALID_TARGET",
    );
  }

  // 確保自己的 friends.json 存在
  await ensureFriendsFile(ctx.client, ctx.config.username);
  const loaded = await loadFriends(ctx.client, ctx.config.username);
  if (!loaded) {
    throw new BuddyMailError(
      "無法載入 friends.json，請重新執行 /buddy-mail:init",
      "FRIENDS_LOAD_FAILED",
    );
  }

  const existing = loaded.data.friends[target];
  if (existing?.status === "accepted") {
    return `${target} 已經是你的好友了 🐧`;
  }
  if (existing?.status === "blocked") {
    throw new BuddyMailError(
      `你先前封鎖了 ${target}，請先手動解除封鎖`,
      "BLOCKED_LOCALLY",
    );
  }

  const timestamp = new Date().toISOString();

  // 在對方 repo 開 friend-request Issue
  const issueNumber = await createFriendRequestIssue(
    ctx.client,
    target,
    ctx.config.username,
    ctx.config.buddyName,
    ctx.config.buddySpecies,
    ctx.config.buddyRarity,
    timestamp,
  );

  // 更新自己的 friends.json
  const nextData = upsertFriend(loaded.data, target, {
    status: "pending",
    requestedAt: timestamp,
  });
  await saveFriends(
    ctx.client,
    ctx.config.username,
    nextData,
    loaded.sha,
    `chore: request friend ${target}`,
  );

  return [
    `🐧 ${ctx.config.buddyName} 把好友邀請送到 ${target} 那邊了！`,
    `   Issue #${issueNumber} 已建立於 ${target}/buddy-mailbox`,
    `   目前狀態：pending（等對方 accept）`,
  ].join("\n");
}
