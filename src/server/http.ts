import { createMcpExpressApp } from "@modelcontextprotocol/express";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpHandler, type McpHttpHandler } from "@modelcontextprotocol/server";
import type { Express } from "express";
import type { Server } from "node:http";
import { DeskStore, getSharedStore } from "../domain/store.js";
import { createApprovalServer, SERVER_NAME } from "./create-server.js";

export interface HttpRuntime {
  app: Express;
  handler: McpHttpHandler;
}

export function createHttpApp(
  store: DeskStore = getSharedStore(),
  host = "127.0.0.1",
): HttpRuntime {
  const handler = createMcpHandler(() => createApprovalServer(store));
  const nodeHandler = toNodeHandler(handler);
  const openBind = host === "0.0.0.0" || host === "::";
  const app = createMcpExpressApp(
    openBind
      ? { host, allowedHosts: ["localhost", "127.0.0.1", "::1"] }
      : { host },
  );

  app.all("/mcp", (req, res) => {
    void nodeHandler(req, res, req.body).catch((error: unknown) => {
      console.error("MCP request failed:", error);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal server error" },
          id: null,
        });
      }
    });
  });

  app.get("/health", (_req, res) => {
    res.json({ ok: true, name: SERVER_NAME });
  });

  return { app, handler };
}

export interface ListeningServer {
  url: string;
  port: number;
  close: () => Promise<void>;
}

export function listenHttp(options: {
  port: number;
  host?: string;
  store?: DeskStore;
}): Promise<ListeningServer> {
  const host = options.host ?? "127.0.0.1";
  const { app, handler } = createHttpApp(options.store ?? getSharedStore(), host);

  return new Promise((resolve, reject) => {
    const server: Server = app.listen(options.port, host);
    server.once("error", reject);
    server.once("listening", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : options.port;
      resolve({
        url: `http://${host}:${port}/mcp`,
        port,
        close: async () => {
          await handler.close();
          await new Promise<void>((done, fail) => {
            server.close((error) => (error ? fail(error) : done()));
          });
        },
      });
    });
  });
}
