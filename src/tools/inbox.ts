import { z } from "zod";
import { listInboxIssues, toInboxMessage } from "../github/issues.js";
import { loadFriends } from "../github/friends.js";
import { ensureFriendsFile } from "../github/mailbox.js";
import type { ToolContext } from "./context.js";
import type { FriendsData, InboxMessage } from "../types.js";

export const inboxInputSchema = {
  page: z.number().int().min(1).optional().describe("頁碼（預設 1）"),
  perPage: z
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe("每頁筆數（預設 20，最大 100）"),
  includeRead: z
    .boolean()
    .optional()
    .describe("是否包含已讀信件（預設 false）"),
};

export interface InboxArgs {
  readonly page?: number;
  readonly perPage?: number;
  readonly includeRead?: boolean;
}

export interface InboxResult {
  readonly messages: readonly InboxMessage[];
  readonly page: number;
  readonly perPage: number;
}

/**
 * Gather and filter inbox messages. Exposed so that `read.ts` can resolve
 * 序號 back to an issue number without duplicating the pipeline.
 */
export async function gatherInbox(
  ctx: ToolContext,
  args: InboxArgs,
): Promise<InboxResult> {
  const page = args.page ?? 1;
  const perPage = args.perPage ?? 20;

  await ensureFriendsFile(ctx.client, ctx.config.username);
  const loaded = await loadFriends(ctx.client, ctx.config.username);
  const friends: FriendsData = loaded?.data ?? {
    version: 1,
    friends: {},
  };

  const issues = await listInboxIssues(ctx.client, ctx.config.username, {
    page,
    perPage,
    includeRead: args.includeRead,
  });

  const filtered = issues
    .map(toInboxMessage)
    .filter((msg) => {
      const entry = friends.friends[msg.sender];
      // 封鎖 → 丟棄
      if (entry?.status === "blocked") return false;
      // 非好友（沒有記錄或不是 accepted）→ 丟棄
      if (entry?.status !== "accepted") return false;
      return true;
    });

  return { messages: filtered, page, perPage };
}

export async function runInbox(
  ctx: ToolContext,
  args: InboxArgs,
): Promise<string> {
  const { messages, page, perPage } = await gatherInbox(ctx, args);

  if (messages.length === 0) {
    return "📭 信箱是空的（或沒有來自好友的新信）";
  }

  const lines: string[] = [
    `📬 信箱（page ${page}, ${messages.length} 封 / 每頁 ${perPage}）`,
    "",
  ];
  messages.forEach((msg, idx) => {
    const seq = idx + 1;
    const readMark = msg.isRead ? "✓" : "•";
    lines.push(
      `  ${readMark} [${seq}] #${msg.issueNumber} from ${msg.sender}  (${msg.timestamp})`,
    );
    lines.push(`      ${msg.preview || "(無內容預覽)"}`);
  });
  lines.push("");
  lines.push(
    "使用 /buddy-mail:read <序號|issue_id|--latest> 讀信；/buddy-mail:reply 回信",
  );
  return lines.join("\n");
}
