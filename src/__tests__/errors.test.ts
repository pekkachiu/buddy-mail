import { describe, it, expect } from "vitest";
import {
  BuddyMailError,
  TokenNotFoundError,
  TokenExpiredError,
  RecipientNotFoundError,
  NotMutualFriendError,
  RateLimitError,
  IssuesDisabledError,
  BlockedError,
} from "../errors.js";

describe("BuddyMailError", () => {
  it("should be an instance of Error", () => {
    const error = new BuddyMailError("test", "TEST");
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe("TEST");
    expect(error.message).toBe("test");
  });
});

describe("TokenNotFoundError", () => {
  it("should have correct code and message", () => {
    const error = new TokenNotFoundError();
    expect(error).toBeInstanceOf(BuddyMailError);
    expect(error.code).toBe("TOKEN_NOT_FOUND");
    expect(error.message).toContain("通行證");
  });
});

describe("TokenExpiredError", () => {
  it("should have correct code", () => {
    const error = new TokenExpiredError();
    expect(error.code).toBe("TOKEN_EXPIRED");
  });
});

describe("RecipientNotFoundError", () => {
  it("should include username in message", () => {
    const error = new RecipientNotFoundError("alice");
    expect(error.code).toBe("RECIPIENT_NOT_FOUND");
    expect(error.message).toContain("alice");
  });
});

describe("NotMutualFriendError", () => {
  it("should include username in message", () => {
    const error = new NotMutualFriendError("bob");
    expect(error.code).toBe("NOT_MUTUAL_FRIEND");
    expect(error.message).toContain("bob");
  });
});

describe("RateLimitError", () => {
  it("should include retryAfter", () => {
    const error = new RateLimitError(60);
    expect(error.code).toBe("RATE_LIMIT");
    expect(error.retryAfter).toBe(60);
    expect(error.message).toContain("60");
  });
});

describe("IssuesDisabledError", () => {
  it("should include username", () => {
    const error = new IssuesDisabledError("charlie");
    expect(error.code).toBe("ISSUES_DISABLED");
    expect(error.message).toContain("charlie");
  });
});

describe("BlockedError", () => {
  it("should include username", () => {
    const error = new BlockedError("spammer");
    expect(error.code).toBe("BLOCKED");
    expect(error.message).toContain("spammer");
  });
});
