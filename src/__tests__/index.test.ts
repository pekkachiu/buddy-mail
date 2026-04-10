import { describe, it, expect, vi } from "vitest";

// Mock dependencies to avoid real connections
vi.mock("keytar", () => ({
  getPassword: vi.fn(),
  setPassword: vi.fn(),
  deletePassword: vi.fn(),
}));

vi.mock("@octokit/rest", () => ({
  Octokit: vi.fn(() => ({})),
}));

describe("MCP Server module", () => {
  it("should export createServer function", async () => {
    const mod = await import("../index.js");
    expect(mod.createServer).toBeDefined();
    expect(typeof mod.createServer).toBe("function");
  });

  it("should create a server instance", async () => {
    const mod = await import("../index.js");
    const server = mod.createServer();
    expect(server).toBeDefined();
  });
});
