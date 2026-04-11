import { Octokit } from "@octokit/rest";
import type { RateLimitInfo } from "../types.js";

export interface ListIssuesOptions {
  readonly labels?: readonly string[];
  readonly state?: "open" | "closed" | "all";
  readonly perPage?: number;
  readonly page?: number;
  readonly since?: string;
}

export interface GitHubIssue {
  readonly number: number;
  readonly title: string;
  readonly body?: string | null;
  readonly state: string;
  readonly created_at: string;
  readonly labels: readonly (string | { name?: string })[];
  readonly user?: { login: string } | null;
  readonly comments: number;
}

export interface GitHubComment {
  readonly id: number;
  readonly body?: string;
  readonly created_at: string;
  readonly user?: { login: string } | null;
}

export interface GitHubFile {
  readonly content: string;
  readonly sha: string;
}

export interface IGitHubClient {
  getAuthenticatedUser(): Promise<string>;
  repoExists(owner: string, repo: string): Promise<boolean>;
  createRepo(name: string, description: string): Promise<void>;
  createIssue(
    owner: string,
    repo: string,
    title: string,
    body: string,
    labels: string[],
  ): Promise<number>;
  listIssues(
    owner: string,
    repo: string,
    options: ListIssuesOptions,
  ): Promise<GitHubIssue[]>;
  getIssue(
    owner: string,
    repo: string,
    issueNumber: number,
  ): Promise<GitHubIssue>;
  updateIssue(
    owner: string,
    repo: string,
    issueNumber: number,
    update: { state?: "open" | "closed"; labels?: string[] },
  ): Promise<void>;
  addLabels(
    owner: string,
    repo: string,
    issueNumber: number,
    labels: string[],
  ): Promise<void>;
  listComments(
    owner: string,
    repo: string,
    issueNumber: number,
  ): Promise<GitHubComment[]>;
  createComment(
    owner: string,
    repo: string,
    issueNumber: number,
    body: string,
  ): Promise<void>;
  getFileContent(
    owner: string,
    repo: string,
    path: string,
  ): Promise<GitHubFile | null>;
  createOrUpdateFile(
    owner: string,
    repo: string,
    path: string,
    content: string,
    message: string,
    sha?: string,
  ): Promise<void>;
  getRateLimit(): RateLimitInfo | null;
}

export class OctokitGitHubClient implements IGitHubClient {
  private readonly octokit: Octokit;
  private rateLimit: RateLimitInfo | null = null;

  constructor(token: string) {
    this.octokit = new Octokit({ auth: token });
  }

  private updateRateLimit(headers: Record<string, string | undefined>): void {
    const remaining = headers["x-ratelimit-remaining"];
    const limit = headers["x-ratelimit-limit"];
    const reset = headers["x-ratelimit-reset"];

    if (remaining !== undefined && limit !== undefined && reset !== undefined) {
      this.rateLimit = {
        remaining: parseInt(remaining, 10),
        limit: parseInt(limit, 10),
        resetAt: new Date(parseInt(reset, 10) * 1000),
      };
    }
  }

  getRateLimit(): RateLimitInfo | null {
    return this.rateLimit;
  }

  async getAuthenticatedUser(): Promise<string> {
    const response = await this.octokit.rest.users.getAuthenticated();
    this.updateRateLimit(response.headers as Record<string, string>);
    return response.data.login;
  }

  async repoExists(owner: string, repo: string): Promise<boolean> {
    try {
      const response = await this.octokit.rest.repos.get({ owner, repo });
      this.updateRateLimit(response.headers as Record<string, string>);
      return true;
    } catch {
      return false;
    }
  }

  async createRepo(name: string, description: string): Promise<void> {
    const response = await this.octokit.rest.repos.createForAuthenticatedUser({
      name,
      description,
      has_issues: true,
      auto_init: true,
      visibility: "public",
    });
    this.updateRateLimit(response.headers as Record<string, string>);
  }

  async createIssue(
    owner: string,
    repo: string,
    title: string,
    body: string,
    labels: string[],
  ): Promise<number> {
    const response = await this.octokit.rest.issues.create({
      owner,
      repo,
      title,
      body,
      labels,
    });
    this.updateRateLimit(response.headers as Record<string, string>);
    return response.data.number;
  }

  async listIssues(
    owner: string,
    repo: string,
    options: ListIssuesOptions,
  ): Promise<GitHubIssue[]> {
    const response = await this.octokit.rest.issues.listForRepo({
      owner,
      repo,
      labels: options.labels?.join(","),
      state: options.state ?? "open",
      per_page: options.perPage ?? 20,
      page: options.page ?? 1,
      since: options.since,
    });
    this.updateRateLimit(response.headers as Record<string, string>);
    return response.data as unknown as GitHubIssue[];
  }

  async getIssue(
    owner: string,
    repo: string,
    issueNumber: number,
  ): Promise<GitHubIssue> {
    const response = await this.octokit.rest.issues.get({
      owner,
      repo,
      issue_number: issueNumber,
    });
    this.updateRateLimit(response.headers as Record<string, string>);
    return response.data as unknown as GitHubIssue;
  }

  async updateIssue(
    owner: string,
    repo: string,
    issueNumber: number,
    update: { state?: "open" | "closed"; labels?: string[] },
  ): Promise<void> {
    const response = await this.octokit.rest.issues.update({
      owner,
      repo,
      issue_number: issueNumber,
      ...update,
    });
    this.updateRateLimit(response.headers as Record<string, string>);
  }

  async addLabels(
    owner: string,
    repo: string,
    issueNumber: number,
    labels: string[],
  ): Promise<void> {
    const response = await this.octokit.rest.issues.addLabels({
      owner,
      repo,
      issue_number: issueNumber,
      labels,
    });
    this.updateRateLimit(response.headers as Record<string, string>);
  }

  async listComments(
    owner: string,
    repo: string,
    issueNumber: number,
  ): Promise<GitHubComment[]> {
    const response = await this.octokit.rest.issues.listComments({
      owner,
      repo,
      issue_number: issueNumber,
    });
    this.updateRateLimit(response.headers as Record<string, string>);
    return response.data as unknown as GitHubComment[];
  }

  async createComment(
    owner: string,
    repo: string,
    issueNumber: number,
    body: string,
  ): Promise<void> {
    const response = await this.octokit.rest.issues.createComment({
      owner,
      repo,
      issue_number: issueNumber,
      body,
    });
    this.updateRateLimit(response.headers as Record<string, string>);
  }

  async getFileContent(
    owner: string,
    repo: string,
    filePath: string,
  ): Promise<GitHubFile | null> {
    try {
      const response = await this.octokit.request(
        "GET /repos/{owner}/{repo}/contents/{path}",
        { owner, repo, path: filePath },
      );
      this.updateRateLimit(response.headers as Record<string, string>);
      const data = response.data as {
        content: string;
        encoding: string;
        sha: string;
      };
      return {
        content: Buffer.from(data.content, "base64").toString("utf-8"),
        sha: data.sha,
      };
    } catch {
      return null;
    }
  }

  async createOrUpdateFile(
    owner: string,
    repo: string,
    filePath: string,
    content: string,
    message: string,
    sha?: string,
  ): Promise<void> {
    const response = await this.octokit.request(
      "PUT /repos/{owner}/{repo}/contents/{path}",
      {
        owner,
        repo,
        path: filePath,
        message,
        content: Buffer.from(content).toString("base64"),
        ...(sha ? { sha } : {}),
      },
    );
    this.updateRateLimit(response.headers as Record<string, string>);
  }
}
