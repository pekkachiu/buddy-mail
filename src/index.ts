import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function createServer(): McpServer {
  const server = new McpServer({
    name: "buddy-mail",
    version: "0.1.0",
  });

  // Tools will be registered in Phase 2 & 3
  return server;
}
