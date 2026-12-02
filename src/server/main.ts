import path from "node:path";
import { pathToFileURL } from "node:url";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { createApprovalServer, SERVER_NAME } from "./create-server.js";
import { listenHttp } from "./http.js";

interface CliOptions {
  http: boolean;
  port: number;
  host: string;
}

const HELP = `Invoice & expense approval desk

Usage:
  npm start                 stdio transport (Claude Desktop, Cursor, VS Code)
  npm start -- --http       Streamable HTTP on 127.0.0.1:3002
  npm start -- --http --port 43117

Options:
  --stdio          Speak MCP on stdin/stdout (default)
  --http           Serve Streamable HTTP at /mcp
  --port <number>  HTTP port (default 3002, or PORT)
  --host <name>    HTTP host (default 127.0.0.1)
  --help           Show this message
`;

export function parseArgs(argv: string[]): CliOptions {
  let http = false;
  let port = Number(process.env.PORT ?? 3002);
  let host = process.env.HOST ?? "127.0.0.1";

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--http") {
      http = true;
    } else if (arg === "--stdio") {
      http = false;
    } else if (arg === "--port") {
      port = Number(argv[index + 1]);
      index += 1;
    } else if (arg?.startsWith("--port=")) {
      port = Number(arg.slice("--port=".length));
    } else if (arg === "--host") {
      host = argv[index + 1] ?? host;
      index += 1;
    } else if (arg === "--help" || arg === "-h") {
      console.error(HELP);
      process.exit(0);
    } else if (arg) {
      console.error(`Unknown argument: ${arg}\n\n${HELP}`);
      process.exit(1);
    }
  }

  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    console.error(`Invalid port: ${port}`);
    process.exit(1);
  }

  return { http, port, host };
}

export async function main(argv = process.argv.slice(2)): Promise<void> {
  const options = parseArgs(argv);
  if (!options.http) {
    serveStdio(() => createApprovalServer());
    return;
  }

  const listening = await listenHttp({ port: options.port, host: options.host });
  console.error(`${SERVER_NAME} listening on ${listening.url}`);
  console.error("Health check: " + listening.url.replace(/\/mcp$/, "/health"));

  const shutdown = async () => {
    await listening.close();
    process.exit(0);
  };
  process.on("SIGINT", () => {
    void shutdown();
  });
  process.on("SIGTERM", () => {
    void shutdown();
  });
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(path.resolve(entry)).href) {
  void main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
