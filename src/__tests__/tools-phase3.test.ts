import { describe, it, expect, vi, beforeEach } from "vitest";
import { runSend } from "../tools/send.js";
import { runInbox, gatherInbox } from "../tools/inbox.js";
import { runRead, resolveIssueNumber } from "../tools/read.js";
import { runReply } from "../tools/reply.js";
import { buildMessageBody } from "../github/issues.js";
import {
  NotMutualFriendError,
  BlockedError,
  RecipientNotFoundError,
  BuddyMailError,
} from "../errors.js";
import type { IGitHubClient, GitHubIssue } from "../github/client.js";
import type { BuddyConfig, FriendsData } from "../types.js";
import type { ToolContext } from "../tools/context.js";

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

const config: BuddyConfig = {
  username: "alice",
  buddyName: "Rune",
  buddySpecies: "penguin",
  buddyRarity: "rare",
};

function makeCtx(client: IGitHubClient): ToolContext {
  return { client, config };
}

function friendsFileResponse(data: FriendsData, sha = "sha-1") {
  return { content: JSON.stringify(data), sha };
}

function makeIssue(overrides: Partial<GitHubIssue> = {}): GitHubIssue {
  return {
    number: 1,
    title: "[buddy-mail] from bob",
    body: buildMessageBody(
      "hi alice",
      "bob",
      "Stone",
      "turtle",
      "common",
      "2026-04-10T14:00:00Z",
    ),
    state: "open",
    created_at: "2026-04-10T14:00:00Z",
    labels: ["buddy-mail"],
    user: { login: "bob" },
    comments: 0,
    ...overrides,
  };
}

// ========== runSend ==========
describe("runSend", () => {
  let client: IGitHubClient;
  beforeEach(() => {
    client = createMockClient();
  });

  it("rejects when target is self", async () => {
    await expect(
      runSend(makeCtx(client), { to: "alice", message: "hi" }),
    ).rejects.toThrow(BuddyMailError);
  });

  it("throws NotMutualFriendError when self friends.json lacks target", async () => {
    vi.mocked(client.getFileContent).mockResolvedValue(
      friendsFileResponse({ version: 1, friends: {} }),
    );
    await expect(
      runSend(makeCtx(client), { to: "bob", message: "hi" }),
    ).rejects.toThrow(NotMutualFriendError);
  });

  it("throws RecipientNotFoundError when target friends.json missing", async () => {
    const selfFriends = friendsFileResponse({
      version: 1,
      friends: { bob: { status: "accepted" } },
    });
    vi.mocked(client.getFileContent)
      // ensureFriendsFile(self)
      .mockResolvedValueOnce(selfFriends)
      // loadFriends(self)
      .mockResolvedValueOnce(selfFriends)
      // loadFriends(target) — missing
      .mockResolvedValueOnce(null);

    await expect(
      runSend(makeCtx(client), { to: "bob", message: "hi" }),
    ).rejects.toThrow(RecipientNotFoundError);
  });

  it("throws BlockedError when target has blocked self", async () => {
    const selfFriends = friendsFileResponse({
      version: 1,
      friends: { bob: { status: "accepted" } },
    });
    const targetFriends = friendsFileResponse({
      version: 1,
      friends: { alice: { status: "blocked" } },
    });
    vi.mocked(client.getFileContent)
      .mockResolvedValueOnce(selfFriends) // ensureFriendsFile(self)
      .mockResolvedValueOnce(selfFriends) // loadFriends(self)
      .mockResolvedValueOnce(targetFriends); // loadFriends(target)

    await expect(
      runSend(makeCtx(client), { to: "bob", message: "hi" }),
    ).rejects.toThrow(BlockedError);
  });

  it("creates message issue when mutual accepted", async () => {
    const selfFriends = friendsFileResponse({
      version: 1,
      friends: { bob: { status: "accepted" } },
    });
    const targetFriends = friendsFileResponse({
      version: 1,
      friends: { alice: { status: "accepted" } },
    });
    vi.mocked(client.getFileContent)
      .mockResolvedValueOnce(selfFriends)
      .mockResolvedValueOnce(selfFriends)
      .mockResolvedValueOnce(targetFriends);
    vi.mocked(client.repoExists).mockResolvedValue(true);
    vi.mocked(client.createIssue).mockResolvedValue(12);

    const out = await runSend(makeCtx(client), {
      to: "bob",
      message: "hello!",
    });
    expect(out).toContain("#12");
    expect(client.createIssue).toHaveBeenCalledWith(
      "bob",
      "buddy-mailbox",
      "[buddy-mail] from alice",
      expect.stringContaining("hello!"),
      ["buddy-mail"],
    );
  });
});

// ========== gatherInbox / runInbox ==========
describe("gatherInbox", () => {
  let client: IGitHubClient;
  beforeEach(() => {
    client = createMockClient();
  });

  it("filters out messages from non-friends and blocked senders", async () => {
    vi.mocked(client.getFileContent).mockResolvedValue(
      friendsFileResponse({
        version: 1,
        friends: {
          bob: { status: "accepted" },
          carol: { status: "pending" },
          dave: { status: "blocked" },
        },
      }),
    );
    vi.mocked(client.listIssues).mockResolvedValue([
      makeIssue({
        number: 1,
        body: buildMessageBody(
          "from bob",
          "bob",
          "Stone",
          "turtle",
          "c",
          "2026-04-10T14:00:00Z",
        ),
      }),
      makeIssue({
        number: 2,
        body: buildMessageBody(
          "from carol",
          "carol",
          "Feather",
          "bird",
          "c",
          "2026-04-10T14:00:00Z",
        ),
      }),
      makeIssue({
        number: 3,
        body: buildMessageBody(
          "from dave",
          "dave",
          "Flame",
          "dragon",
          "c",
          "2026-04-10T14:00:00Z",
        ),
      }),
      makeIssue({
        number: 4,
        body: buildMessageBody(
          "from eve",
          "eve",
          "Leaf",
          "frog",
          "c",
          "2026-04-10T14:00:00Z",
        ),
      }),
    ]);

    const { messages } = await gatherInbox(makeCtx(client), {});
    expect(messages.map((m) => m.issueNumber)).toEqual([1]);
  });
});

describe("runInbox", () => {
  it("returns empty message when no inbox", async () => {
    const client = createMockClient();
    vi.mocked(client.getFileContent).mockResolvedValue(
      friendsFileResponse({ version: 1, friends: {} }),
    );
    vi.mocked(client.listIssues).mockResolvedValue([]);
    const out = await runInbox(makeCtx(client), {});
    expect(out).toContain("📭");
  });

  it("renders inbox with sequence numbers", async () => {
    const client = createMockClient();
    vi.mocked(client.getFileContent).mockResolvedValue(
      friendsFileResponse({
        version: 1,
        friends: { bob: { status: "accepted" } },
      }),
    );
    vi.mocked(client.listIssues).mockResolvedValue([makeIssue({ number: 5 })]);
    const out = await runInbox(makeCtx(client), {});
    expect(out).toContain("[1]");
    expect(out).toContain("#5");
    expect(out).toContain("bob");
  });
});

// ========== resolveIssueNumber ==========
describe("resolveIssueNumber", () => {
  let client: IGitHubClient;
  beforeEach(() => {
    client = createMockClient();
  });

  function primeInbox(numbers: number[]) {
    vi.mocked(client.getFileContent).mockResolvedValue(
      friendsFileResponse({
        version: 1,
        friends: { bob: { status: "accepted" } },
      }),
    );
    vi.mocked(client.listIssues).mockResolvedValue(
      numbers.map((n) => makeIssue({ number: n })),
    );
  }

  it("--latest returns first inbox issue number", async () => {
    primeInbox([11, 7, 3]);
    expect(await resolveIssueNumber(makeCtx(client), "--latest")).toBe(11);
  });

  it("--latest throws when empty", async () => {
    primeInbox([]);
    await expect(
      resolveIssueNumber(makeCtx(client), "--latest"),
    ).rejects.toThrow(BuddyMailError);
  });

  it("small numeric is treated as 序號", async () => {
    primeInbox([11, 7, 3]);
    expect(await resolveIssueNumber(makeCtx(client), "2")).toBe(7);
  });

  it("#-prefixed is treated as issue ID", async () => {
    primeInbox([11, 7, 3]);
    expect(await resolveIssueNumber(makeCtx(client), "#99")).toBe(99);
  });

  it("invalid target throws", async () => {
    await expect(resolveIssueNumber(makeCtx(client), "abc")).rejects.toThrow(
      BuddyMailError,
    );
  });
});

// ========== runRead ==========
describe("runRead", () => {
  it("fetches full message and marks read", async () => {
    const client = createMockClient();
    vi.mocked(client.getFileContent).mockResolvedValue(
      friendsFileResponse({
        version: 1,
        friends: { bob: { status: "accepted" } },
      }),
    );
    vi.mocked(client.listIssues).mockResolvedValue([makeIssue({ number: 7 })]);
    vi.mocked(client.getIssue).mockResolvedValue(makeIssue({ number: 7 }));
    vi.mocked(client.listComments).mockResolvedValue([]);

    const out = await runRead(makeCtx(client), { target: "1" });
    expect(out).toContain("#7");
    expect(out).toContain("hi alice");
    expect(client.addLabels).toHaveBeenCalledWith("alice", "buddy-mailbox", 7, [
      "read",
    ]);
  });
});

// ========== runReply ==========
describe("runReply", () => {
  it("creates a comment on the resolved issue", async () => {
    const client = createMockClient();
    vi.mocked(client.getFileContent).mockResolvedValue(
      friendsFileResponse({
        version: 1,
        friends: { bob: { status: "accepted" } },
      }),
    );
    vi.mocked(client.listIssues).mockResolvedValue([makeIssue({ number: 7 })]);

    const out = await runReply(makeCtx(client), {
      target: "#7",
      message: "thanks!",
    });
    expect(out).toContain("#7");
    expect(client.createComment).toHaveBeenCalledWith(
      "alice",
      "buddy-mailbox",
      7,
      expect.stringContaining("thanks!"),
    );
    expect(client.addLabels).toHaveBeenCalledWith("alice", "buddy-mailbox", 7, [
      "replied",
    ]);
  });

  it("rejects empty message", async () => {
    const client = createMockClient();
    await expect(
      runReply(makeCtx(client), { target: "#1", message: "   " }),
    ).rejects.toThrow(BuddyMailError);
  });
});
