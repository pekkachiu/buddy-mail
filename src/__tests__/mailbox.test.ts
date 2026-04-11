import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  ensureMailboxRepo,
  ensureFriendsFile,
  createEmptyFriends,
  MAILBOX_REPO,
  FRIENDS_FILE,
  FRIENDS_FILE_VERSION,
} from "../github/mailbox.js";
import type { IGitHubClient } from "../github/client.js";

function createMockClient(): IGitHubClient {
  return {
    getAuthenticatedUser: vi.fn(),
    repoExists: vi.fn(),
    createRepo: vi.fn(),
    createIssue: vi.fn(),
    listIssues: vi.fn(),
    getIssue: vi.fn(),
    updateIssue: vi.fn(),
    addLabels: vi.fn(),
    listComments: vi.fn(),
    createComment: vi.fn(),
    getFileContent: vi.fn(),
    createOrUpdateFile: vi.fn(),
    getRateLimit: vi.fn(),
  } as unknown as IGitHubClient;
}

describe("createEmptyFriends", () => {
  it("should return versioned empty friends data", () => {
    const empty = createEmptyFriends();
    expect(empty.version).toBe(FRIENDS_FILE_VERSION);
    expect(empty.friends).toEqual({});
  });
});

describe("ensureMailboxRepo", () => {
  let client: IGitHubClient;

  beforeEach(() => {
    client = createMockClient();
  });

  it("should not create repo when it already exists", async () => {
    vi.mocked(client.repoExists).mockResolvedValue(true);

    const result = await ensureMailboxRepo(client, "pekka-dev");

    expect(result.created).toBe(false);
    expect(client.createRepo).not.toHaveBeenCalled();
  });

  it("should create repo when it does not exist", async () => {
    vi.mocked(client.repoExists).mockResolvedValue(false);
    vi.mocked(client.createRepo).mockResolvedValue(undefined);

    const result = await ensureMailboxRepo(client, "pekka-dev");

    expect(result.created).toBe(true);
    expect(client.createRepo).toHaveBeenCalledWith(
      MAILBOX_REPO,
      expect.any(String),
    );
  });
});

describe("ensureFriendsFile", () => {
  let client: IGitHubClient;

  beforeEach(() => {
    client = createMockClient();
  });

  it("should return existing friends data when file exists", async () => {
    const existing = {
      version: 1,
      friends: { alice: { status: "accepted", since: "2026-04-10T00:00:00Z" } },
    };
    vi.mocked(client.getFileContent).mockResolvedValue({
      content: JSON.stringify(existing),
      sha: "abc",
    });

    const result = await ensureFriendsFile(client, "pekka-dev");

    expect(result).toEqual(existing);
    expect(client.createOrUpdateFile).not.toHaveBeenCalled();
  });

  it("should create friends.json when missing", async () => {
    vi.mocked(client.getFileContent).mockResolvedValue(null);
    vi.mocked(client.createOrUpdateFile).mockResolvedValue(undefined);

    const result = await ensureFriendsFile(client, "pekka-dev");

    expect(result).toEqual(createEmptyFriends());
    expect(client.createOrUpdateFile).toHaveBeenCalledWith(
      "pekka-dev",
      MAILBOX_REPO,
      FRIENDS_FILE,
      expect.stringContaining("\"version\""),
      expect.any(String),
    );
  });
});
