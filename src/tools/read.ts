import { z } from "zod";
import {
  fetchFullMessage,
  markIssueRead,
} from "../github/issues.js";
import { gatherInbox } from "./inbox.js";
import { BuddyMailError } from "../errors.js";
import type { ToolContext } from "./context.js";
import type { FullMessage } from "../types.js";

export const readInputSchema = {
  target: z
    .string()
    .min(1)
    .describe("序號（1,2,3...）、issue ID（#42 或 42）或 --latest"),
};

export interface ReadArgs {
  readonly target: string;
}

/**
 * Resolve the user's target string to an issue number.
 * - "--latest" → newest (首篇)
 * - "#42" / "42" when > current perPage → treat as issue ID directly
 * - small number → 序號 in the current inbox listing
 */
export async function resolveIssueNumber(
  ctx: ToolContext,
  target: string,
): Promise<number> {
  const trimmed = target.trim();

  if (trimmed === "--latest") {
    const { messages } = await gatherInbox(ctx, {});
    if (messages.length === 0) {
      throw new BuddyMailError(
        "信箱沒有可讀取的信件",
        "INBOX_EMPTY",
      );
    }
    return messages[0].issueNumber;
  }

  // Strip optional "#" prefix
  const numeric = trimmed.startsWith("#") ? trimmed.slice(1) : trimmed;
  if (!/^\d+$/.test(numeric)) {
    throw new BuddyMailError(
      `無法解析讀信目標：${target}`,
      "INVALID_READ_TARGET",
    );
  }
  const value = parseInt(numeric, 10);

  // Heuristic: if user passed with a "#" prefix, always treat as issue ID
  if (trimmed.startsWith("#")) {
    return value;
  }

  // Otherwise: if value is within 1..perPage, treat as 序號; else issue ID
  const { messages, perPage } = await gatherInbox(ctx, {});
  if (value >= 1 && value <= perPage && value <= messages.length) {
    return messages[value - 1].issueNumber;
  }
  return value;
}

export async function runRead(
  ctx: ToolContext,
  args: ReadArgs,
): Promise<string> {
  const issueNumber = await resolveIssueNumber(ctx, args.target);
  const msg = await fetchFullMessage(
    ctx.client,
    ctx.config.username,
    issueNumber,
  );

  // 自動標記已讀
  try {
    await markIssueRead(ctx.client, ctx.config.username, issueNumber);
  } catch {
    // 非致命：讀信仍應成功
  }

  return formatFullMessage(msg);
}

export function formatFullMessage(msg: FullMessage): string {
  const lines: string[] = [
    `📨 #${msg.issueNumber}  from ${msg.sender}`,
    `   ${msg.timestamp}`,
  ];
  if (msg.buddyName) {
    lines.push(`   🐧 ${msg.buddyName}${msg.buddySpecies ? ` (${msg.buddySpecies})` : ""}`);
  }
  lines.push("");
  lines.push(msg.body || "(無內容)");

  if (msg.comments.length > 0) {
    lines.push("");
    lines.push(`--- 對話串（${msg.comments.length}）---`);
    for (const c of msg.comments) {
      lines.push(`  [${c.timestamp}] ${c.author}: ${c.body}`);
    }
  }
  return lines.join("\n");
}
