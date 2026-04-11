import { z } from "zod";
import {
  findFriendRequestFrom,
  closeFriendRequestIssue,
  loadFriends,
  saveFriends,
  upsertFriend,
} from "../github/friends.js";
import { ensureFriendsFile } from "../github/mailbox.js";
import { BuddyMailError } from "../errors.js";
import type { ToolContext } from "./context.js";

export const acceptFriendInputSchema = {
  username: z.string().min(1).describe("要接受的好友邀請寄件人"),
};

export interface AcceptFriendArgs {
  readonly username: string;
}

export async function runAcceptFriend(
  ctx: ToolContext,
  args: AcceptFriendArgs,
): Promise<string> {
  const sender = args.username.trim();

  const request = await findFriendRequestFrom(
    ctx.client,
    ctx.config.username,
    sender,
  );
  if (!request) {
    throw new BuddyMailError(
      `找不到來自 ${sender} 的好友邀請`,
      "FRIEND_REQUEST_NOT_FOUND",
    );
  }

  await ensureFriendsFile(ctx.client, ctx.config.username);
  const loaded = await loadFriends(ctx.client, ctx.config.username);
  if (!loaded) {
    throw new BuddyMailError("無法載入 friends.json", "FRIENDS_LOAD_FAILED");
  }

  const timestamp = new Date().toISOString();
  const nextData = upsertFriend(loaded.data, sender, {
    status: "accepted",
    since: timestamp,
  });
  await saveFriends(
    ctx.client,
    ctx.config.username,
    nextData,
    loaded.sha,
    `chore: accept friend ${sender}`,
  );

  // 關閉好友邀請 issue 並留言
  await closeFriendRequestIssue(
    ctx.client,
    ctx.config.username,
    request.issueNumber,
    [],
    `✅ 已接受好友邀請（by ${ctx.config.username}）`,
  );

  return [
    `🎉 你和 ${sender} 現在是 Buddy 好友了！`,
    `   下次 ${sender} 操作時會自動同步到他們的 friends.json。`,
  ].join("\n");
}
