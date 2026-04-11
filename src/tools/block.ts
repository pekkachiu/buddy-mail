import { z } from "zod";
import {
  loadFriends,
  saveFriends,
  upsertFriend,
} from "../github/friends.js";
import { ensureFriendsFile } from "../github/mailbox.js";
import { BuddyMailError } from "../errors.js";
import type { ToolContext } from "./context.js";

export const blockInputSchema = {
  username: z.string().min(1).describe("要封鎖的 GitHub username"),
};

export interface BlockArgs {
  readonly username: string;
}

export async function runBlock(
  ctx: ToolContext,
  args: BlockArgs,
): Promise<string> {
  const target = args.username.trim();
  if (target === ctx.config.username) {
    throw new BuddyMailError(
      "不能封鎖自己",
      "INVALID_TARGET",
    );
  }

  await ensureFriendsFile(ctx.client, ctx.config.username);
  const loaded = await loadFriends(ctx.client, ctx.config.username);
  if (!loaded) {
    throw new BuddyMailError(
      "無法載入 friends.json",
      "FRIENDS_LOAD_FAILED",
    );
  }

  const timestamp = new Date().toISOString();
  const nextData = upsertFriend(loaded.data, target, {
    status: "blocked",
    blockedAt: timestamp,
  });
  await saveFriends(
    ctx.client,
    ctx.config.username,
    nextData,
    loaded.sha,
    `chore: block ${target}`,
  );

  return `🚫 已封鎖 ${target}，之後來自他的訊息會被過濾`;
}
