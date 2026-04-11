import { loadFriends } from "../github/friends.js";
import { ensureFriendsFile } from "../github/mailbox.js";
import type { ToolContext } from "./context.js";
import type { FriendEntry } from "../types.js";

export const friendsInputSchema = {};

export async function runFriends(ctx: ToolContext): Promise<string> {
  await ensureFriendsFile(ctx.client, ctx.config.username);
  const loaded = await loadFriends(ctx.client, ctx.config.username);
  const entries: [string, FriendEntry][] = loaded
    ? Object.entries(loaded.data.friends)
    : [];

  if (entries.length === 0) {
    return "👥 你還沒有任何好友。用 /buddy-mail:add-friend <github_username> 加好友吧！";
  }

  const accepted = entries.filter(([, e]) => e.status === "accepted");
  const pending = entries.filter(([, e]) => e.status === "pending");
  const blocked = entries.filter(([, e]) => e.status === "blocked");

  const lines: string[] = [`👥 好友清單（共 ${entries.length}）`];

  if (accepted.length > 0) {
    lines.push("", "✅ 已接受：");
    for (const [name, entry] of accepted) {
      lines.push(`  • ${name}${entry.since ? ` (since ${entry.since})` : ""}`);
    }
  }
  if (pending.length > 0) {
    lines.push("", "⏳ 等待對方接受：");
    for (const [name, entry] of pending) {
      lines.push(
        `  • ${name}${entry.requestedAt ? ` (sent ${entry.requestedAt})` : ""}`,
      );
    }
  }
  if (blocked.length > 0) {
    lines.push("", "🚫 已封鎖：");
    for (const [name, entry] of blocked) {
      lines.push(
        `  • ${name}${entry.blockedAt ? ` (blocked ${entry.blockedAt})` : ""}`,
      );
    }
  }

  return lines.join("\n");
}
