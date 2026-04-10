import * as fs from "node:fs/promises";
import * as path from "node:path";
import * as os from "node:os";
import * as keytar from "keytar";
import type { BuddyConfig } from "../types.js";
import { TokenNotFoundError } from "../errors.js";

const SERVICE_NAME = "buddy-mail";
const ACCOUNT_NAME = "github-token";

export const CONFIG_DIR = path.join(os.homedir(), ".claude-buddy-mail");
const DEFAULT_CONFIG_PATH = path.join(CONFIG_DIR, "config.json");

export async function getToken(): Promise<string> {
  const envToken = process.env["BUDDY_MAIL_GITHUB_TOKEN"];
  if (envToken) {
    return envToken;
  }

  const keychainToken = await keytar.getPassword(SERVICE_NAME, ACCOUNT_NAME);
  if (keychainToken) {
    return keychainToken;
  }

  throw new TokenNotFoundError();
}

export async function saveToken(token: string): Promise<void> {
  await keytar.setPassword(SERVICE_NAME, ACCOUNT_NAME, token);
}

export async function loadConfig(
  configPath: string = DEFAULT_CONFIG_PATH,
): Promise<BuddyConfig | null> {
  try {
    const content = await fs.readFile(configPath, "utf-8");
    return JSON.parse(content) as BuddyConfig;
  } catch {
    return null;
  }
}

export async function saveConfig(
  config: BuddyConfig,
  configPath: string = DEFAULT_CONFIG_PATH,
): Promise<void> {
  await fs.mkdir(path.dirname(configPath), { recursive: true });
  await fs.writeFile(configPath, JSON.stringify(config, null, 2), "utf-8");
}
