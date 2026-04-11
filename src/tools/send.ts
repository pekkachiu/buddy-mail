import { z } from "zod";
import {
  loadFriends,
  isMutualAccepted,
} from "../github/friends.js";
import { createMessageIssue } from "../github/issues.js";
import { ensureFriendsFile } from "../github/mailbox.js";
import {
  BlockedError,
  BuddyMailError,
  NotMutualFriendError,
  RecipientNotFoundError,
} from "../errors.js";
import type { ToolContext } from "./context.js";

export const sendInputSchema = {
  to: z.string().min(1).describe("收件人 GitHub username"),
  message: z.string().min(1).describe("訊息內容"),
};

export interface SendArgs {
  readonly to: string;
  readonly message: string;
}

export async function runSend(
  ctx: ToolContext,
  args: SendArgs,
): Promise<string> {
  const target = args.to.trim();
  const content = args.message.trim();

  if (target === ctx.config.username) {
    throw new BuddyMailError("不能寄信給自己喔", "INVALID_TARGET");
  }
  if (!content) {
    throw new BuddyMailError("訊息內容不可為空", "EMPTY_MESSAGE");
  }

  // 1. 載入自己的 friends.json 並確認對方 accepted
  await ensureFriendsFile(ctx.client, ctx.config.username);
  const selfLoaded = await loadFriends(ctx.client, ctx.config.username);
  if (!selfLoaded) {
    throw new BuddyMailError(
      "無法載入 friends.json，請重新執行 /buddy-mail:init",
      "FRIENDS_LOAD_FAILED",
    );
  }
  const selfEntry = selfLoaded.data.friends[target];
  if (selfEntry?.status === "blocked") {
    throw new BuddyMailError(
      `你先前封鎖了 ${target}，請先解除封鎖才能寄信`,
      "BLOCKED_LOCALLY",
    );
  }
  if (selfEntry?.status !== "accepted") {
    throw new NotMutualFriendError(target);
  }

  // 2. 載入對方的 friends.json 確認自己 accepted 且未被封鎖
  const targetLoaded = await loadFriends(ctx.client, target);
  if (!targetLoaded) {
    throw new RecipientNotFoundError(target);
  }
  const targetEntry = targetLoaded.data.friends[ctx.config.username];
  if (targetEntry?.status === "blocked") {
    throw new BlockedError(target);
  }
  if (
    !isMutualAccepted(
      selfLoaded.data,
      targetLoaded.data,
      ctx.config.username,
      target,
    )
  ) {
    throw new NotMutualFriendError(target);
  }

  // 3. 建立 Issue（createMessageIssue 會驗證 mailbox repo 存在）
  const timestamp = new Date().toISOString();
  const issueNumber = await createMessageIssue(
    ctx.client,
    target,
    ctx.config.username,
    ctx.config.buddyName,
    ctx.config.buddySpecies,
    ctx.config.buddyRarity,
    content,
    timestamp,
  );

  return [
    `🐧 ${ctx.config.buddyName} 帶著信出發了！`,
    `   收件人：${target}`,
    `   Issue #${issueNumber} 已送達 ${target}/buddy-mailbox`,
  ].join("\n");
}
