import { listFriendRequestIssues } from "../github/friends.js";
import type { ToolContext } from "./context.js";

export const friendRequestsInputSchema = {};

export async function runFriendRequests(ctx: ToolContext): Promise<string> {
  const requests = await listFriendRequestIssues(
    ctx.client,
    ctx.config.username,
  );

  if (requests.length === 0) {
    return "📭 目前沒有待處理的好友邀請";
  }

  const lines = [
    `📬 待處理的好友邀請（${requests.length}）`,
    "",
    ...requests.map(
      (r, i) =>
        `  ${i + 1}. ${r.sender}  (issue #${r.issueNumber}, ${r.timestamp})`,
    ),
    "",
    "接受：/buddy-mail:accept-friend <username>",
    "拒絕：/buddy-mail:reject-friend <username>",
  ];
  return lines.join("\n");
}
