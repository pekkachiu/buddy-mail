import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import * as os from "node:os";

// Mock keytar before importing config
vi.mock("keytar", () => ({
  getPassword: vi.fn(),
  setPassword: vi.fn(),
  deletePassword: vi.fn(),
}));

import {
  getToken,
  saveToken,
  loadConfig,
  saveConfig,
  CONFIG_DIR,
} from "../config/index.js";
import type { BuddyConfig } from "../types.js";
import { TokenNotFoundError } from "../errors.js";
import * as keytar from "keytar";

const mockedKeytar = vi.mocked(keytar);

describe("getToken", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.resetAllMocks();
  });

  it("should return token from environment variable first", async () => {
    vi.stubEnv("BUDDY_MAIL_GITHUB_TOKEN", "env-token-123");
    mockedKeytar.getPassword.mockResolvedValue("keychain-token");

    const token = await getToken();
    expect(token).toBe("env-token-123");
    expect(mockedKeytar.getPassword).not.toHaveBeenCalled();
  });

  it("should fall back to keychain when env var is not set", async () => {
    mockedKeytar.getPassword.mockResolvedValue("keychain-token");

    const token = await getToken();
    expect(token).toBe("keychain-token");
    expect(mockedKeytar.getPassword).toHaveBeenCalledWith(
      "buddy-mail",
      "github-token",
    );
  });

  it("should throw TokenNotFoundError when no token found", async () => {
    mockedKeytar.getPassword.mockResolvedValue(null);

    await expect(getToken()).rejects.toThrow(TokenNotFoundError);
  });
});

describe("saveToken", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("should save token to keychain", async () => {
    mockedKeytar.setPassword.mockResolvedValue();

    await saveToken("my-token");
    expect(mockedKeytar.setPassword).toHaveBeenCalledWith(
      "buddy-mail",
      "github-token",
      "my-token",
    );
  });
});

describe("loadConfig / saveConfig", () => {
  let tmpDir: string;
  let originalConfigDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "buddy-mail-test-"));
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it("should return null when config file does not exist", async () => {
    const config = await loadConfig(path.join(tmpDir, "config.json"));
    expect(config).toBeNull();
  });

  it("should save and load config", async () => {
    const configPath = path.join(tmpDir, "config.json");
    const config: BuddyConfig = {
      username: "pekka-dev",
      buddyName: "Rune",
      buddySpecies: "penguin",
      buddyRarity: "rare",
    };

    await saveConfig(config, configPath);
    const loaded = await loadConfig(configPath);

    expect(loaded).toEqual(config);
  });

  it("should create directory if it does not exist", async () => {
    const configPath = path.join(tmpDir, "subdir", "config.json");
    const config: BuddyConfig = {
      username: "test",
      buddyName: "Buddy",
      buddySpecies: "cat",
      buddyRarity: "common",
    };

    await saveConfig(config, configPath);
    const loaded = await loadConfig(configPath);

    expect(loaded).toEqual(config);
  });
});
