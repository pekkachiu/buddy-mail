import { z } from "zod";
import { replyToIssue } from "../github/issues.js";
import { resolveIssueNumber } from "./read.js";
import { BuddyMailError } from "../errors.js";
import type { ToolContext } from "./context.js";

export const replyInputSchema = {
  target: z
    .string()
    .min(1)
    .describe("序號（1,2,3...）、issue ID（#42 或 42）或 --latest"),
  message: z.string().min(1).describe("回覆內容"),
};

export interface ReplyArgs {
  readonly target: string;
  readonly message: string;
}

export async function runReply(
  ctx: ToolContext,
  args: ReplyArgs,
): Promise<string> {
  const content = args.message.trim();
  if (!content) {
    throw new BuddyMailError("回覆內容不可為空", "EMPTY_MESSAGE");
  }

  const issueNumber = await resolveIssueNumber(ctx, args.target);
  const timestamp = new Date().toISOString();

  await replyToIssue(
    ctx.client,
    ctx.config.username,
    issueNumber,
    content,
    ctx.config.username,
    ctx.config.buddyName,
    ctx.config.buddySpecies,
    timestamp,
  );

  return [
    `🐧 ${ctx.config.buddyName} 已在 #${issueNumber} 留下回覆`,
    `   時間：${timestamp}`,
  ].join("\n");
}
