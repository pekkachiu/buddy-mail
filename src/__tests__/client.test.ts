import { describe, it, expect, vi, beforeEach } from "vitest";
import { OctokitGitHubClient } from "../github/client.js";
import type { RateLimitInfo } from "../types.js";

// Mock Octokit
const mockRequest = vi.fn();
const mockOctokit = {
  rest: {
    repos: {
      get: vi.fn(),
      createForAuthenticatedUser: vi.fn(),
    },
    issues: {
      listForRepo: vi.fn(),
      get: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      addLabels: vi.fn(),
      listComments: vi.fn(),
      createComment: vi.fn(),
    },
    users: {
      getAuthenticated: vi.fn(),
    },
  },
  request: mockRequest,
};

vi.mock("@octokit/rest", () => ({
  Octokit: vi.fn(() => mockOctokit),
}));

describe("OctokitGitHubClient", () => {
  let client: OctokitGitHubClient;

  beforeEach(() => {
    vi.clearAllMocks();
    client = new OctokitGitHubClient("fake-token");
  });

  describe("getAuthenticatedUser", () => {
    it("should return the authenticated username", async () => {
      mockOctokit.rest.users.getAuthenticated.mockResolvedValue({
        data: { login: "pekka-dev" },
        headers: {
          "x-ratelimit-remaining": "4999",
          "x-ratelimit-limit": "5000",
          "x-ratelimit-reset": "1700000000",
        },
      });

      const username = await client.getAuthenticatedUser();
      expect(username).toBe("pekka-dev");
    });
  });

  describe("repoExists", () => {
    it("should return true when repo exists", async () => {
      mockOctokit.rest.repos.get.mockResolvedValue({
        data: { full_name: "pekka-dev/buddy-mailbox" },
        headers: {
          "x-ratelimit-remaining": "4999",
          "x-ratelimit-limit": "5000",
          "x-ratelimit-reset": "1700000000",
        },
      });

      const exists = await client.repoExists("pekka-dev", "buddy-mailbox");
      expect(exists).toBe(true);
    });

    it("should return false when repo does not exist", async () => {
      mockOctokit.rest.repos.get.mockRejectedValue({ status: 404 });

      const exists = await client.repoExists("pekka-dev", "buddy-mailbox");
      expect(exists).toBe(false);
    });
  });

  describe("createRepo", () => {
    it("should create a public repo", async () => {
      mockOctokit.rest.repos.createForAuthenticatedUser.mockResolvedValue({
        data: { full_name: "pekka-dev/buddy-mailbox" },
        headers: {
          "x-ratelimit-remaining": "4999",
          "x-ratelimit-limit": "5000",
          "x-ratelimit-reset": "1700000000",
        },
      });

      await client.createRepo("buddy-mailbox", "My buddy-mail mailbox");
      expect(
        mockOctokit.rest.repos.createForAuthenticatedUser,
      ).toHaveBeenCalledWith({
        name: "buddy-mailbox",
        description: "My buddy-mail mailbox",
        has_issues: true,
        auto_init: true,
        visibility: "public",
      });
    });
  });

  describe("createIssue", () => {
    it("should create an issue with labels", async () => {
      mockOctokit.rest.issues.create.mockResolvedValue({
        data: { number: 42 },
        headers: {
          "x-ratelimit-remaining": "4999",
          "x-ratelimit-limit": "5000",
          "x-ratelimit-reset": "1700000000",
        },
      });

      const issueNumber = await client.createIssue(
        "alice",
        "buddy-mailbox",
        "[buddy-mail] from pekka-dev",
        "Hello!",
        ["buddy-mail"],
      );

      expect(issueNumber).toBe(42);
      expect(mockOctokit.rest.issues.create).toHaveBeenCalledWith({
        owner: "alice",
        repo: "buddy-mailbox",
        title: "[buddy-mail] from pekka-dev",
        body: "Hello!",
        labels: ["buddy-mail"],
      });
    });
  });

  describe("listIssues", () => {
    it("should list issues with labels filter", async () => {
      mockOctokit.rest.issues.listForRepo.mockResolvedValue({
        data: [
          {
            number: 1,
            title: "[buddy-mail] from alice",
            created_at: "2026-04-10T14:00:00Z",
          },
        ],
        headers: {
          "x-ratelimit-remaining": "4999",
          "x-ratelimit-limit": "5000",
          "x-ratelimit-reset": "1700000000",
        },
      });

      const issues = await client.listIssues("pekka-dev", "buddy-mailbox", {
        labels: ["buddy-mail"],
        state: "open",
        perPage: 20,
      });

      expect(issues).toHaveLength(1);
      expect(issues[0].number).toBe(1);
    });
  });

  describe("rate limit tracking", () => {
    it("should track rate limit from response headers", async () => {
      mockOctokit.rest.users.getAuthenticated.mockResolvedValue({
        data: { login: "pekka-dev" },
        headers: {
          "x-ratelimit-remaining": "4500",
          "x-ratelimit-limit": "5000",
          "x-ratelimit-reset": "1700000000",
        },
      });

      await client.getAuthenticatedUser();
      const rateLimit = client.getRateLimit();

      expect(rateLimit).not.toBeNull();
      expect(rateLimit!.remaining).toBe(4500);
      expect(rateLimit!.limit).toBe(5000);
    });

    it("should return null when no API call has been made", () => {
      const freshClient = new OctokitGitHubClient("token");
      expect(freshClient.getRateLimit()).toBeNull();
    });
  });

  describe("getFileContent", () => {
    it("should return file content decoded from base64 with sha", async () => {
      const content = JSON.stringify({ version: 1, friends: {} });
      const encoded = Buffer.from(content).toString("base64");

      mockRequest.mockResolvedValue({
        data: { content: encoded, encoding: "base64", sha: "abc123" },
        headers: {
          "x-ratelimit-remaining": "4999",
          "x-ratelimit-limit": "5000",
          "x-ratelimit-reset": "1700000000",
        },
      });

      const result = await client.getFileContent(
        "pekka-dev",
        "buddy-mailbox",
        "friends.json",
      );
      expect(result).toEqual({ content, sha: "abc123" });
    });

    it("should return null when file not found", async () => {
      mockRequest.mockRejectedValue({ status: 404 });

      const result = await client.getFileContent(
        "pekka-dev",
        "buddy-mailbox",
        "friends.json",
      );
      expect(result).toBeNull();
    });
  });

  describe("createOrUpdateFile", () => {
    it("should create a new file", async () => {
      mockRequest.mockResolvedValue({
        data: {},
        headers: {
          "x-ratelimit-remaining": "4999",
          "x-ratelimit-limit": "5000",
          "x-ratelimit-reset": "1700000000",
        },
      });

      await client.createOrUpdateFile(
        "pekka-dev",
        "buddy-mailbox",
        "friends.json",
        '{"version":1}',
        "init friends.json",
      );

      expect(mockRequest).toHaveBeenCalledWith(
        "PUT /repos/{owner}/{repo}/contents/{path}",
        expect.objectContaining({
          owner: "pekka-dev",
          repo: "buddy-mailbox",
          path: "friends.json",
          message: "init friends.json",
        }),
      );
    });
  });
});
