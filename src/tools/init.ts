import { z } from "zod";
import { OctokitGitHubClient } from "../github/client.js";
import {
  ensureMailboxRepo,
  ensureFriendsFile,
} from "../github/mailbox.js";
import { getToken, saveToken, saveConfig, loadConfig } from "../config/index.js";
import type { BuddyConfig } from "../types.js";
import { TokenNotFoundError } from "../errors.js";

export const initInputSchema = {
  token: z
    .string()
    .optional()
    .describe("GitHub Fine-Grained Token（Issues + Contents 權限）。若已設定 BUDDY_MAIL_GITHUB_TOKEN 環境變數或已存入 Keychain 可省略。"),
  buddyName: z
    .string()
    .optional()
    .describe("Buddy 的名字（預設 Rune）"),
  buddySpecies: z
    .string()
    .optional()
    .describe("Buddy 的物種（預設 penguin）"),
  buddyRarity: z
    .string()
    .optional()
    .describe("Buddy 的稀有度（預設 common）"),
};

const PRIVACY_WARNING = [
  "⚠️  隱私警告",
  "buddy-mailbox 必須是 public repo（GitHub Issues API 限制）。",
  "所有訊息、好友名單、友誼狀態都會公開於 GitHub 上。",
  "請勿傳送機密資訊、密鑰、或任何你不希望公開的內容。",
].join("\n");

export interface InitArgs {
  readonly token?: string;
  readonly buddyName?: string;
  readonly buddySpecies?: string;
  readonly buddyRarity?: string;
}

export async function runInit(args: InitArgs): Promise<string> {
  // 1. 取得或儲存 token
  if (args.token) {
    await saveToken(args.token);
  }
  let token: string;
  try {
    token = args.token ?? (await getToken());
  } catch (error) {
    if (error instanceof TokenNotFoundError) {
      throw new TokenNotFoundError();
    }
    throw error;
  }

  const client = new OctokitGitHubClient(token);

  // 2. 取得使用者名稱
  const username = await client.getAuthenticatedUser();

  // 3. 確保 mailbox repo 存在
  const { created } = await ensureMailboxRepo(client, username);

  // 4. 確保 friends.json 存在
  await ensureFriendsFile(client, username);

  // 5. 儲存本地 config（如果已存在則合併）
  const existing = await loadConfig();
  const config: BuddyConfig = {
    username,
    buddyName: args.buddyName ?? existing?.buddyName ?? "Rune",
    buddySpecies: args.buddySpecies ?? existing?.buddySpecies ?? "penguin",
    buddyRarity: args.buddyRarity ?? existing?.buddyRarity ?? "common",
  };
  await saveConfig(config);

  // 6. 組合訊息
  const lines = [
    PRIVACY_WARNING,
    "",
    `🎉 buddy-mail 初始化完成！`,
    `  • 使用者：${username}`,
    `  • Mailbox：${username}/buddy-mailbox ${created ? "（已建立）" : "（已存在）"}`,
    `  • Buddy：${config.buddyName}（${config.buddySpecies}・${config.buddyRarity}）`,
    "",
    "下一步：",
    "  /buddy-mail:add-friend <github_username>   加好友",
    "  /buddy-mail:friends                          查看好友清單",
    "  /buddy-mail:inbox                            查看信箱",
  ];
  return lines.join("\n");
}
