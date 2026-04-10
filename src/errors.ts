export class BuddyMailError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = "BuddyMailError";
  }
}

export class TokenNotFoundError extends BuddyMailError {
  constructor() {
    super(
      "Rune 找不到通行證...請先執行 /buddy-mail:init",
      "TOKEN_NOT_FOUND",
    );
    this.name = "TokenNotFoundError";
  }
}

export class TokenExpiredError extends BuddyMailError {
  constructor() {
    super(
      "通行證過期了，請重新執行 /buddy-mail:init",
      "TOKEN_EXPIRED",
    );
    this.name = "TokenExpiredError";
  }
}

export class RecipientNotFoundError extends BuddyMailError {
  constructor(username: string) {
    super(
      `對方 (${username}) 還沒開通 buddy-mail，Rune 帶著信回來了`,
      "RECIPIENT_NOT_FOUND",
    );
    this.name = "RecipientNotFoundError";
  }
}

export class NotMutualFriendError extends BuddyMailError {
  constructor(username: string) {
    super(
      `你和 ${username} 還不是好友，請先 /buddy-mail:add-friend ${username}`,
      "NOT_MUTUAL_FRIEND",
    );
    this.name = "NotMutualFriendError";
  }
}

export class RateLimitError extends BuddyMailError {
  public readonly retryAfter: number;

  constructor(retryAfter: number) {
    super(
      `GitHub 說太頻繁了，Rune 休息一下，${retryAfter} 秒後再試`,
      "RATE_LIMIT",
    );
    this.name = "RateLimitError";
    this.retryAfter = retryAfter;
  }
}

export class IssuesDisabledError extends BuddyMailError {
  constructor(username: string) {
    super(
      `${username} 的信箱關閉了，無法投遞`,
      "ISSUES_DISABLED",
    );
    this.name = "IssuesDisabledError";
  }
}

export class BlockedError extends BuddyMailError {
  constructor(username: string) {
    super(
      `${username} 不接受你的信件`,
      "BLOCKED",
    );
    this.name = "BlockedError";
  }
}
