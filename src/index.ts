import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { BuddyMailError } from "./errors.js";
import { buildContext } from "./tools/context.js";
import { initInputSchema, runInit } from "./tools/init.js";
import { addFriendInputSchema, runAddFriend } from "./tools/add-friend.js";
import {
  acceptFriendInputSchema,
  runAcceptFriend,
} from "./tools/accept-friend.js";
import {
  rejectFriendInputSchema,
  runRejectFriend,
} from "./tools/reject-friend.js";
import {
  friendRequestsInputSchema,
  runFriendRequests,
} from "./tools/friend-requests.js";
import { friendsInputSchema, runFriends } from "./tools/friends.js";
import { blockInputSchema, runBlock } from "./tools/block.js";

function textResult(text: string, isError = false): CallToolResult {
  const result: CallToolResult = {
    content: [{ type: "text", text }],
  };
  if (isError) result.isError = true;
  return result;
}

async function wrap(run: () => Promise<string>): Promise<CallToolResult> {
  try {
    const text = await run();
    return textResult(text);
  } catch (error) {
    if (error instanceof BuddyMailError) {
      return textResult(`[${error.code}] ${error.message}`, true);
    }
    const message = error instanceof Error ? error.message : String(error);
    return textResult(`未預期的錯誤：${message}`, true);
  }
}

export function createServer(): McpServer {
  const server = new McpServer({
    name: "buddy-mail",
    version: "0.1.0",
  });

  server.registerTool(
    "buddy_mail_init",
    {
      description:
        "初始化 buddy-mail：建立 mailbox repo、friends.json，將 GitHub Token 安全存入 Keychain，並顯示隱私警告",
      inputSchema: initInputSchema,
    },
    async (args) => wrap(() => runInit(args)),
  );

  server.registerTool(
    "buddy_mail_add_friend",
    {
      description:
        "寄送好友邀請：在對方的 buddy-mailbox 開 friend-request Issue，並把對方加入自己 friends.json（pending）",
      inputSchema: addFriendInputSchema,
    },
    async (args) =>
      wrap(async () => {
        const ctx = await buildContext();
        return runAddFriend(ctx, args);
      }),
  );

  server.registerTool(
    "buddy_mail_accept_friend",
    {
      description: "接受好友邀請：更新 friends.json、關閉對應 issue 並留言確認",
      inputSchema: acceptFriendInputSchema,
    },
    async (args) =>
      wrap(async () => {
        const ctx = await buildContext();
        return runAcceptFriend(ctx, args);
      }),
  );

  server.registerTool(
    "buddy_mail_reject_friend",
    {
      description: "拒絕好友邀請：在對應 issue 加上 rejected label 並關閉",
      inputSchema: rejectFriendInputSchema,
    },
    async (args) =>
      wrap(async () => {
        const ctx = await buildContext();
        return runRejectFriend(ctx, args);
      }),
  );

  server.registerTool(
    "buddy_mail_friend_requests",
    {
      description: "列出所有待處理的好友邀請（open friend-request issues）",
      inputSchema: friendRequestsInputSchema,
    },
    async () =>
      wrap(async () => {
        const ctx = await buildContext();
        return runFriendRequests(ctx);
      }),
  );

  server.registerTool(
    "buddy_mail_friends",
    {
      description: "列出自己 friends.json 中的好友清單與狀態",
      inputSchema: friendsInputSchema,
    },
    async () =>
      wrap(async () => {
        const ctx = await buildContext();
        return runFriends(ctx);
      }),
  );

  server.registerTool(
    "buddy_mail_block",
    {
      description: "將使用者標記為 blocked，之後的訊息會被過濾",
      inputSchema: blockInputSchema,
    },
    async (args) =>
      wrap(async () => {
        const ctx = await buildContext();
        return runBlock(ctx, args);
      }),
  );

  return server;
}
