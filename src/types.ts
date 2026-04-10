export type FriendStatus = "pending" | "accepted" | "blocked";

export interface FriendEntry {
  readonly status: FriendStatus;
  readonly since?: string;
  readonly requestedAt?: string;
  readonly blockedAt?: string;
}

export interface FriendsData {
  readonly version: number;
  readonly friends: Readonly<Record<string, FriendEntry>>;
}

export interface BuddyConfig {
  readonly username: string;
  readonly buddyName: string;
  readonly buddySpecies: string;
  readonly buddyRarity: string;
}

export interface MailMetadata {
  readonly version: number;
  readonly type: "message" | "friend-request";
  readonly sender: string;
  readonly buddyName: string;
  readonly buddySpecies: string;
  readonly timestamp: string;
  readonly attachments: readonly string[];
}

export interface InboxMessage {
  readonly issueNumber: number;
  readonly sender: string;
  readonly timestamp: string;
  readonly preview: string;
  readonly isRead: boolean;
}

export interface FullMessage {
  readonly issueNumber: number;
  readonly sender: string;
  readonly buddyName: string;
  readonly buddySpecies: string;
  readonly timestamp: string;
  readonly body: string;
  readonly comments: readonly MessageComment[];
}

export interface MessageComment {
  readonly author: string;
  readonly body: string;
  readonly timestamp: string;
}

export interface RateLimitInfo {
  readonly remaining: number;
  readonly limit: number;
  readonly resetAt: Date;
}
