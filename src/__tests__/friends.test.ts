import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  upsertFriend,
  removeFriend,
  isMutualAccepted,
  buildFriendRequestTitle,
  buildFriendRequestBody,
  parseFriendRequestMeta,
  parseSenderFromTitle,
  createFriendRequestIssue,
  listFriendRequestIssues,
  findFriendRequestFrom,
  closeFriendRequestIssue,
  loadFriends,
  saveFriends,
} from "../github/friends.js";
import { RecipientNotFoundError } from "../errors.js";
import type { FriendsData } from "../types.js";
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

const emptyFriends: FriendsData = { version: 1, friends: {} };

describe("upsertFriend", () => {
  it("should add a new friend without mutating the original", () => {
    const next = upsertFriend(emptyFriends, "alice", {
      status: "pending",
      requestedAt: "2026-04-10T00:00:00Z",
    });

    expect(next.friends.alice?.status).toBe("pending");
    expect(emptyFriends.friends).toEqual({});
  });

  it("should replace an existing friend entry", () => {
    const base: FriendsData = {
      version: 1,
      friends: { alice: { status: "pending" } },
    };
    const next = upsertFriend(base, "alice", {
      status: "accepted",
      since: "2026-04-11T00:00:00Z",
    });

    expect(next.friends.alice?.status).toBe("accepted");
    expect(base.friends.alice?.status).toBe("pending");
  });
});

describe("removeFriend", () => {
  it("should remove a friend entry", () => {
    const base: FriendsData = {
      version: 1,
      friends: {
        alice: { status: "accepted" },
        bob: { status: "pending" },
      },
    };
    const next = removeFriend(base, "alice");

    expect(next.friends.alice).toBeUndefined();
    expect(next.friends.bob).toBeDefined();
    expect(base.friends.alice).toBeDefined();
  });
});

describe("isMutualAccepted", () => {
  it("should return true when both sides accepted", () => {
    const selfFriends: FriendsData = {
      version: 1,
      friends: { bob: { status: "accepted" } },
    };
    const bobFriends: FriendsData = {
      version: 1,
      friends: { alice: { status: "accepted" } },
    };

    expect(isMutualAccepted(selfFriends, bobFriends, "alice", "bob")).toBe(true);
  });

  it("should return false when one side is pending", () => {
    const selfFriends: FriendsData = {
      version: 1,
      friends: { bob: { status: "accepted" } },
    };
    const bobFriends: FriendsData = {
      version: 1,
      friends: { alice: { status: "pending" } },
    };

    expect(isMutualAccepted(selfFriends, bobFriends, "alice", "bob")).toBe(false);
  });
});

describe("friend-request body parsing", () => {
  it("buildFriendRequestTitle prefixes sender", () => {
    expect(buildFriendRequestTitle("alice")).toBe(
      "[buddy-mail:friend-request] from alice",
    );
  });

  it("buildFriendRequestBody embeds meta that can be parsed back", () => {
    const body = buildFriendRequestBody(
      "alice",
      "Rune",
      "penguin",
      "rare",
      "2026-04-10T14:00:00Z",
    );
    const meta = parseFriendRequestMeta(body);
    expect(meta).not.toBeNull();
    expect(meta?.sender).toBe("alice");
    expect(meta?.type).toBe("friend-request");
    expect(meta?.timestamp).toBe("2026-04-10T14:00:00Z");
  });

  it("parseFriendRequestMeta returns null for missing meta", () => {
    expect(parseFriendRequestMeta("just a body with no meta")).toBeNull();
    expect(parseFriendRequestMeta(null)).toBeNull();
  });

  it("parseSenderFromTitle extracts sender or null", () => {
    expect(
      parseSenderFromTitle("[buddy-mail:friend-request] from alice"),
    ).toBe("alice");
    expect(parseSenderFromTitle("random title")).toBeNull();
  });
});

describe("createFriendRequestIssue", () => {
  let client: IGitHubClient;

  beforeEach(() => {
    client = createMockClient();
  });

  it("throws RecipientNotFoundError when target has no mailbox", async () => {
    vi.mocked(client.repoExists).mockResolvedValue(false);

    await expect(
      createFriendRequestIssue(
        client,
        "bob",
        "alice",
        "Rune",
        "penguin",
        "rare",
        "2026-04-10T14:00:00Z",
      ),
    ).rejects.toThrow(RecipientNotFoundError);
    expect(client.createIssue).not.toHaveBeenCalled();
  });

  it("creates issue with buddy-mail + friend-request labels", async () => {
    vi.mocked(client.repoExists).mockResolvedValue(true);
    vi.mocked(client.createIssue).mockResolvedValue(7);

    const issueNumber = await createFriendRequestIssue(
      client,
      "bob",
      "alice",
      "Rune",
      "penguin",
      "rare",
      "2026-04-10T14:00:00Z",
    );

    expect(issueNumber).toBe(7);
    expect(client.createIssue).toHaveBeenCalledWith(
      "bob",
      "buddy-mailbox",
      "[buddy-mail:friend-request] from alice",
      expect.stringContaining("friend-request"),
      ["buddy-mail", "friend-request"],
    );
  });
});

describe("listFriendRequestIssues / findFriendRequestFrom", () => {
  let client: IGitHubClient;

  beforeEach(() => {
    client = createMockClient();
  });

  it("lists friend requests and parses sender from meta", async () => {
    const body = buildFriendRequestBody(
      "alice",
      "Rune",
      "penguin",
      "rare",
      "2026-04-10T00:00:00Z",
    );
    vi.mocked(client.listIssues).mockResolvedValue([
      {
        number: 3,
        title: "[buddy-mail:friend-request] from alice",
        body,
        state: "open",
        created_at: "2026-04-10T00:00:00Z",
        labels: ["friend-request"],
        user: { login: "alice" },
        comments: 0,
      },
    ]);

    const list = await listFriendRequestIssues(client, "bob");
    expect(list).toHaveLength(1);
    expect(list[0].sender).toBe("alice");
    expect(list[0].issueNumber).toBe(3);

    const found = await findFriendRequestFrom(client, "bob", "alice");
    expect(found?.issueNumber).toBe(3);
  });
});

describe("closeFriendRequestIssue", () => {
  let client: IGitHubClient;

  beforeEach(() => {
    client = createMockClient();
  });

  it("adds comment, labels, then closes the issue", async () => {
    vi.mocked(client.createComment).mockResolvedValue(undefined);
    vi.mocked(client.addLabels).mockResolvedValue(undefined);
    vi.mocked(client.updateIssue).mockResolvedValue(undefined);

    await closeFriendRequestIssue(
      client,
      "bob",
      3,
      ["rejected"],
      "已拒絕",
    );

    expect(client.createComment).toHaveBeenCalledWith(
      "bob",
      "buddy-mailbox",
      3,
      "已拒絕",
    );
    expect(client.addLabels).toHaveBeenCalledWith(
      "bob",
      "buddy-mailbox",
      3,
      ["rejected"],
    );
    expect(client.updateIssue).toHaveBeenCalledWith(
      "bob",
      "buddy-mailbox",
      3,
      { state: "closed" },
    );
  });
});

describe("loadFriends / saveFriends", () => {
  let client: IGitHubClient;

  beforeEach(() => {
    client = createMockClient();
  });

  it("loadFriends returns null when friends.json missing", async () => {
    vi.mocked(client.getFileContent).mockResolvedValue(null);
    expect(await loadFriends(client, "alice")).toBeNull();
  });

  it("loadFriends parses content and sha", async () => {
    const data: FriendsData = {
      version: 1,
      friends: { bob: { status: "pending" } },
    };
    vi.mocked(client.getFileContent).mockResolvedValue({
      content: JSON.stringify(data),
      sha: "sha-1",
    });

    const result = await loadFriends(client, "alice");
    expect(result?.data).toEqual(data);
    expect(result?.sha).toBe("sha-1");
  });

  it("saveFriends writes JSON with sha", async () => {
    vi.mocked(client.createOrUpdateFile).mockResolvedValue(undefined);
    const data: FriendsData = {
      version: 1,
      friends: { bob: { status: "accepted" } },
    };

    await saveFriends(client, "alice", data, "sha-1", "update friends");

    expect(client.createOrUpdateFile).toHaveBeenCalledWith(
      "alice",
      "buddy-mailbox",
      "friends.json",
      expect.stringContaining("\"bob\""),
      "update friends",
      "sha-1",
    );
  });
});
