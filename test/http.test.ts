import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { DeskStore } from "../src/domain/store.js";
import { APPROVAL_UI_URI } from "../src/server/create-server.js";
import { listenHttp } from "../src/server/http.js";

describe("streamable HTTP", () => {
  it("serves the same tools and keeps decisions in the shared store", async () => {
    const store = new DeskStore(() => new Date(2026, 11, 1, 12, 0, 0));
    const listening = await listenHttp({ port: 0, host: "127.0.0.1", store });
    const client = new Client(
      { name: "approval-desk-http-test", version: "1.0.0" },
      { versionNegotiation: { mode: "legacy" } },
    );
    const transport = new StreamableHTTPClientTransport(new URL(listening.url));

    try {
      await client.connect(transport);
      const listed = await client.listTools();
      const opener = listed.tools.find((tool) => tool.name === "open_approval_desk");
      const meta = opener?._meta as { ui?: { resourceUri?: string } } | undefined;
      assert.equal(meta?.ui?.resourceUri, APPROVAL_UI_URI);

      const health = await fetch(listening.url.replace(/\/mcp$/, "/health"));
      assert.equal(health.status, 200);
      const body = (await health.json()) as { ok: boolean };
      assert.equal(body.ok, true);

      const decided = await client.callTool({
        name: "decide_invoice",
        arguments: { id: "inv_northwind", decision: "approve", note: "HTTP path." },
      });
      assert.notEqual(decided.isError, true);
      assert.equal(store.get("inv_northwind")?.status, "approved");
      assert.equal(store.get("inv_northwind")?.reviewerNote, "HTTP path.");
    } finally {
      await client.close();
      await listening.close();
    }
  });
});
