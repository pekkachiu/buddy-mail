import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  buildMessageTitle,
  buildMessageBody,
  parseMessageMeta,
  parseSenderFromMessageTitle,
  extractMessageContent,
  buildPreview,
  isInboxMessageIssue,
  hasLabel,
  createMessageIssue,
  listInboxIssues,
  toInboxMessage,
  fetchFullMessage,
  markIssueRead,
  replyToIssue,
  buildReplyBody,
} from "../github/issues.js";
import {
  RecipientNotFoundError,
  IssuesDisabledError,
} from "../errors.js";
import type { IGitHubClient, GitHubIssue } from "../github/client.js";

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

function makeIssue(overrides: Partial<GitHubIssue> = {}): GitHubIssue {
  return {
    number: 1,
    title: "[buddy-mail] from alice",
    body: "body",
    state: "open",
    created_at: "2026-04-10T14:00:00Z",
    labels: ["buddy-mail"],
    user: { login: "alice" },
    comments: 0,
    ...overrides,
  };
}

describe("buildMessageTitle", () => {
  it("prefixes sender", () => {
    expect(buildMessageTitle("alice")).toBe("[buddy-mail] from alice");
  });
});

describe("buildMessageBody / parseMessageMeta", () => {
  it("embeds meta that parses back", () => {
    const body = buildMessageBody(
      "hello world",
      "alice",
      "Rune",
      "penguin",
      "rare",
      "2026-04-10T14:00:00Z",
    );
    const meta = parseMessageMeta(body);
    expect(meta).not.toBeNull();
    expect(meta?.sender).toBe("alice");
    expect(meta?.type).toBe("message");
    expect(meta?.buddyName).toBe("Rune");
    expect(meta?.timestamp).toBe("2026-04-10T14:00:00Z");
  });

  it("body contains the content in the 訊息 section", () => {
    const body = buildMessageBody(
      "hey check PR #42",
      "alice",
      "Rune",
      "penguin",
      "rare",
      "2026-04-10T14:00:00Z",
    );
    expect(body).toContain("**訊息：**");
    expect(body).toContain("hey check PR #42");
  });

  it("parseMessageMeta returns null for friend-request meta", () => {
    const body =
      "<!-- buddy-mail-meta\n" +
      JSON.stringify({ type: "friend-request", sender: "alice" }) +
      "\n-->";
    expect(parseMessageMeta(body)).toBeNull();
  });

  it("parseMessageMeta returns null when meta is missing", () => {
    expect(parseMessageMeta("plain body")).toBeNull();
    expect(parseMessageMeta(null)).toBeNull();
  });
});

describe("parseSenderFromMessageTitle", () => {
  it("extracts sender", () => {
    expect(parseSenderFromMessageTitle("[buddy-mail] from alice")).toBe(
      "alice",
    );
  });

  it("returns null for unrelated titles", () => {
    expect(parseSenderFromMessageTitle("random")).toBeNull();
    expect(
      parseSenderFromMessageTitle("[buddy-mail:friend-request] from alice"),
    ).toBeNull();
  });
});

describe("extractMessageContent", () => {
  it("extracts content between marker and footer", () => {
    const body = buildMessageBody(
      "line1\nline2",
      "alice",
      "Rune",
      "penguin",
      "rare",
      "2026-04-10T14:00:00Z",
    );
    expect(extractMessageContent(body)).toBe("line1\nline2");
  });

  it("falls back to whole body (sans meta) if marker missing", () => {
    const body =
      "just text\n\n<!-- buddy-mail-meta\n{}\n-->";
    expect(extractMessageContent(body)).toBe("just text");
  });

  it("returns empty string for null body", () => {
    expect(extractMessageContent(null)).toBe("");
  });
});

describe("buildPreview", () => {
  it("collapses whitespace", () => {
    expect(buildPreview("hello   world\n\nbye")).toBe("hello world bye");
  });

  it("truncates long content", () => {
    const long = "a".repeat(200);
    const preview = buildPreview(long);
    expect(preview.length).toBeLessThanOrEqual(80);
    expect(preview.endsWith("…")).toBe(true);
  });
});

describe("hasLabel / isInboxMessageIssue", () => {
  it("detects string labels", () => {
    const issue = makeIssue({ labels: ["buddy-mail", "read"] });
    expect(hasLabel(issue, "read")).toBe(true);
    expect(hasLabel(issue, "buddy-mail")).toBe(true);
  });

  it("detects object labels", () => {
    const issue = makeIssue({
      labels: [{ name: "buddy-mail" }, { name: "friend-request" }],
    });
    expect(hasLabel(issue, "friend-request")).toBe(true);
  });

  it("inbox message issue requires buddy-mail and NOT friend-request", () => {
    expect(isInboxMessageIssue(makeIssue({ labels: ["buddy-mail"] }))).toBe(
      true,
    );
    expect(
      isInboxMessageIssue(
        makeIssue({ labels: ["buddy-mail", "friend-request"] }),
      ),
    ).toBe(false);
    expect(isInboxMessageIssue(makeIssue({ labels: ["other"] }))).toBe(false);
  });
});

describe("createMessageIssue", () => {
  let client: IGitHubClient;

  beforeEach(() => {
    client = createMockClient();
  });

  it("throws RecipientNotFoundError when target mailbox missing", async () => {
    vi.mocked(client.repoExists).mockResolvedValue(false);

    await expect(
      createMessageIssue(
        client,
        "bob",
        "alice",
        "Rune",
        "penguin",
        "rare",
        "hi",
        "2026-04-10T14:00:00Z",
      ),
    ).rejects.toThrow(RecipientNotFoundError);
    expect(client.createIssue).not.toHaveBeenCalled();
  });

  it("creates issue with buddy-mail label only", async () => {
    vi.mocked(client.repoExists).mockResolvedValue(true);
    vi.mocked(client.createIssue).mockResolvedValue(42);

    const n = await createMessageIssue(
      client,
      "bob",
      "alice",
      "Rune",
      "penguin",
      "rare",
      "hi",
      "2026-04-10T14:00:00Z",
    );

    expect(n).toBe(42);
    expect(client.createIssue).toHaveBeenCalledWith(
      "bob",
      "buddy-mailbox",
      "[buddy-mail] from alice",
      expect.stringContaining("hi"),
      ["buddy-mail"],
    );
  });

  it("converts 'Issues disabled' errors", async () => {
    vi.mocked(client.repoExists).mockResolvedValue(true);
    vi.mocked(client.createIssue).mockRejectedValue(
      new Error("Issues are disabled for this repo"),
    );

    await expect(
      createMessageIssue(
        client,
        "bob",
        "alice",
        "Rune",
        "penguin",
        "rare",
        "hi",
        "2026-04-10T14:00:00Z",
      ),
    ).rejects.toThrow(IssuesDisabledError);
  });
});

describe("listInboxIssues", () => {
  let client: IGitHubClient;

  beforeEach(() => {
    client = createMockClient();
  });

  it("filters out friend-request and read issues by default", async () => {
    vi.mocked(client.listIssues).mockResolvedValue([
      makeIssue({ number: 1, labels: ["buddy-mail"] }),
      makeIssue({ number: 2, labels: ["buddy-mail", "friend-request"] }),
      makeIssue({ number: 3, labels: ["buddy-mail", "read"] }),
    ]);

    const list = await listInboxIssues(client, "alice");
    expect(list.map((i) => i.number)).toEqual([1]);
  });

  it("includes read when includeRead=true", async () => {
    vi.mocked(client.listIssues).mockResolvedValue([
      makeIssue({ number: 1, labels: ["buddy-mail"] }),
      makeIssue({ number: 3, labels: ["buddy-mail", "read"] }),
    ]);

    const list = await listInboxIssues(client, "alice", { includeRead: true });
    expect(list.map((i) => i.number)).toEqual([1, 3]);
  });

  it("passes pagination options through", async () => {
    vi.mocked(client.listIssues).mockResolvedValue([]);
    await listInboxIssues(client, "alice", { perPage: 5, page: 2 });
    expect(client.listIssues).toHaveBeenCalledWith(
      "alice",
      "buddy-mailbox",
      expect.objectContaining({ perPage: 5, page: 2 }),
    );
  });
});

describe("toInboxMessage", () => {
  it("uses meta sender/timestamp when available", () => {
    const body = buildMessageBody(
      "hey there",
      "alice",
      "Rune",
      "penguin",
      "rare",
      "2026-04-10T14:00:00Z",
    );
    const msg = toInboxMessage(
      makeIssue({ body, labels: ["buddy-mail"], number: 5 }),
    );
    expect(msg.sender).toBe("alice");
    expect(msg.timestamp).toBe("2026-04-10T14:00:00Z");
    expect(msg.preview).toContain("hey there");
    expect(msg.issueNumber).toBe(5);
    expect(msg.isRead).toBe(false);
  });

  it("marks isRead when read label present", () => {
    const msg = toInboxMessage(
      makeIssue({ labels: ["buddy-mail", "read"] }),
    );
    expect(msg.isRead).toBe(true);
  });
});

describe("fetchFullMessage", () => {
  it("returns body + comments", async () => {
    const client = createMockClient();
    const body = buildMessageBody(
      "hello full",
      "alice",
      "Rune",
      "penguin",
      "rare",
      "2026-04-10T14:00:00Z",
    );
    vi.mocked(client.getIssue).mockResolvedValue(
      makeIssue({ number: 7, body, labels: ["buddy-mail"] }),
    );
    vi.mocked(client.listComments).mockResolvedValue([
      {
        id: 1,
        body: "reply text",
        created_at: "2026-04-10T15:00:00Z",
        user: { login: "bob" },
      },
    ]);

    const msg = await fetchFullMessage(client, "bob", 7);
    expect(msg.sender).toBe("alice");
    expect(msg.body).toBe("hello full");
    expect(msg.comments).toHaveLength(1);
    expect(msg.comments[0].author).toBe("bob");
  });
});

describe("markIssueRead", () => {
  it("adds read label", async () => {
    const client = createMockClient();
    await markIssueRead(client, "alice", 3);
    expect(client.addLabels).toHaveBeenCalledWith(
      "alice",
      "buddy-mailbox",
      3,
      ["read"],
    );
  });
});

describe("replyToIssue", () => {
  it("creates comment and adds replied label", async () => {
    const client = createMockClient();
    await replyToIssue(
      client,
      "alice",
      3,
      "got it",
      "bob",
      "Stone",
      "turtle",
      "2026-04-10T16:00:00Z",
    );
    expect(client.createComment).toHaveBeenCalledWith(
      "alice",
      "buddy-mailbox",
      3,
      expect.stringContaining("got it"),
    );
    expect(client.addLabels).toHaveBeenCalledWith(
      "alice",
      "buddy-mailbox",
      3,
      ["replied"],
    );
  });
});

describe("buildReplyBody", () => {
  it("embeds meta", () => {
    const body = buildReplyBody(
      "sure",
      "bob",
      "Stone",
      "turtle",
      "2026-04-10T16:00:00Z",
    );
    const meta = parseMessageMeta(body);
    expect(meta?.sender).toBe("bob");
    expect(meta?.buddyName).toBe("Stone");
  });
});
