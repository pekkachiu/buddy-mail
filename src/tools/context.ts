import { OctokitGitHubClient, type IGitHubClient } from "../github/client.js";
import { getToken, loadConfig } from "../config/index.js";
import type { BuddyConfig } from "../types.js";
import { BuddyMailError } from "../errors.js";

export interface ToolContext {
  readonly client: IGitHubClient;
  readonly config: BuddyConfig;
}

/**
 * Build a tool context for authenticated-only tools (everything except init).
 * Requires that `/buddy-mail:init` has already run so a token and config exist.
 */
export async function buildContext(): Promise<ToolContext> {
  const token = await getToken();
  const config = await loadConfig();
  if (!config) {
    throw new BuddyMailError(
      "找不到 buddy-mail 設定檔，請先執行 /buddy-mail:init",
      "CONFIG_NOT_FOUND",
    );
  }
  return {
    client: new OctokitGitHubClient(token),
    config,
  };
}
