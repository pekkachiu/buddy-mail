import { z } from "zod";
import {
  findFriendRequestFrom,
  closeFriendRequestIssue,
} from "../github/friends.js";
import { LABELS } from "../github/mailbox.js";
import { BuddyMailError } from "../errors.js";
import type { ToolContext } from "./context.js";

export const rejectFriendInputSchema = {
  username: z.string().min(1).describe("要拒絕的好友邀請寄件人"),
};

export interface RejectFriendArgs {
  readonly username: string;
}

export async function runRejectFriend(
  ctx: ToolContext,
  args: RejectFriendArgs,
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

  await closeFriendRequestIssue(
    ctx.client,
    ctx.config.username,
    request.issueNumber,
    [LABELS.REJECTED],
    `❌ 拒絕了這個好友邀請`,
  );

  return `已拒絕 ${sender} 的好友邀請（issue #${request.issueNumber}）`;
}
