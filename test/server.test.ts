import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Client, InMemoryTransport, type CallToolResult } from "@modelcontextprotocol/client";
import { RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { DeskStore } from "../src/domain/store.js";
import {
  APPROVAL_UI_URI,
  createApprovalServer,
} from "../src/server/create-server.js";
import { parseArgs } from "../src/server/main.js";

const clock = new Date(2026, 11, 1, 12, 0, 0);

function freshStore(): DeskStore {
  return new DeskStore(() => new Date(clock.getTime()));
}

async function withClient(
  store: DeskStore,
  run: (client: Client) => Promise<void>,
): Promise<void> {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createApprovalServer(store);
  const client = new Client({ name: "approval-desk-test", version: "1.0.0" });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  try {
    await run(client);
  } finally {
    await client.close();
    await server.close();
  }
}

function data(result: CallToolResult): Record<string, unknown> {
  assert.notEqual(result.isError, true, text(result));
  assert.ok(result.structuredContent);
  return result.structuredContent;
}

function text(result: CallToolResult): string {
  return result.content
    .map((block) => (block.type === "text" ? block.text : ""))
    .join("\n");
}

describe("MCP tools and UI resource", () => {
  it("registers the approval UI on open_approval_desk and as a ui:// resource", async () => {
    await withClient(freshStore(), async (client) => {
      const listed = await client.listTools();
      const names = listed.tools.map((tool) => tool.name).sort();
      assert.deepEqual(names, [
        "decide_invoice",
        "get_invoice",
        "list_invoices",
        "open_approval_desk",
        "reset_demo_data",
      ]);

      const opener = listed.tools.find((tool) => tool.name === "open_approval_desk");
      assert.ok(opener);
      const meta = opener._meta as {
        ui?: { resourceUri?: string };
        "ui/resourceUri"?: string;
      };
      assert.equal(meta.ui?.resourceUri, APPROVAL_UI_URI);
      assert.equal(meta["ui/resourceUri"], APPROVAL_UI_URI);

      const resources = await client.listResources();
      const resource = resources.resources.find((item) => item.uri === APPROVAL_UI_URI);
      assert.ok(resource);
      assert.equal(resource.mimeType, RESOURCE_MIME_TYPE);

      const read = await client.readResource({ uri: APPROVAL_UI_URI });
      const content = read.contents[0];
      assert.ok(content);
      assert.equal(content.mimeType, "text/html;profile=mcp-app");
      assert.equal("text" in content ? content.text.includes("<!doctype html>") || content.text.includes("<!DOCTYPE html>") : false, true);
      const html = "text" in content ? content.text : "";
      assert.match(html, /id="root"/);
      assert.match(html, /Approval desk/);
      assert.doesNotMatch(html, /<script[^>]+src=/i);
      assert.doesNotMatch(html, /unpkg\.com/);

      const uiMeta = content._meta as {
        ui?: { prefersBorder?: boolean; csp?: { connectDomains?: string[] } };
      };
      assert.equal(uiMeta.ui?.prefersBorder, true);
      assert.deepEqual(uiMeta.ui?.csp?.connectDomains, []);
    });
  });

  it("opens the desk, reads an exception, and transitions approve, reject, and flag", async () => {
    const store = freshStore();
    await withClient(store, async (client) => {
      const opened = await client.callTool({
        name: "open_approval_desk",
        arguments: { attentionOnly: true },
      });
      const openedData = data(opened);
      const summary = openedData.summary as { exceptionCount: number; pendingCount: number };
      assert.equal(summary.pendingCount, 5);
      assert.equal(summary.exceptionCount, 5);
      assert.equal((openedData.matches as unknown[]).length, 5);
      assert.equal((openedData.invoices as unknown[]).length, 8);
      assert.match(text(opened), /PO mismatch/);

      const listed = await client.callTool({
        name: "list_invoices",
        arguments: { status: "pending" },
      });
      assert.equal((data(listed).invoices as unknown[]).length, 5);

      const helios = await client.callTool({
        name: "get_invoice",
        arguments: { id: "inv_helios" },
      });
      const heliosInvoice = data(helios).invoice as {
        flags: { code: string; detail: string }[];
        lineItems: unknown[];
      };
      assert.equal(heliosInvoice.flags[0]?.code, "po_mismatch");
      assert.match(heliosInvoice.flags[0]?.detail ?? "", /PO-7781/);
      assert.ok(heliosInvoice.lineItems.length >= 2);
      assert.match(text(helios), /Helios Cloud/);

      const missing = await client.callTool({
        name: "get_invoice",
        arguments: { id: "nope" },
      });
      assert.equal(missing.isError, true);

      const approved = await client.callTool({
        name: "decide_invoice",
        arguments: {
          id: "inv_northwind",
          decision: "approve",
          note: "PO matches.",
          glCategory: "Marketing",
        },
      });
      const approvedInvoice = data(approved).invoice as {
        status: string;
        glCategory: string;
        glOverridden: boolean;
      };
      assert.equal(approvedInvoice.status, "approved");
      assert.equal(approvedInvoice.glCategory, "Marketing");
      assert.equal(approvedInvoice.glOverridden, true);
      assert.match(text(approved), /Approved INV-10482/);

      const rejected = await client.callTool({
        name: "decide_invoice",
        arguments: { id: "inv_helios", decision: "reject", note: "Over PO." },
      });
      assert.equal((data(rejected).invoice as { status: string }).status, "rejected");

      const flagged = await client.callTool({
        name: "decide_invoice",
        arguments: { id: "exp_maya", decision: "flag" },
      });
      assert.equal((data(flagged).invoice as { status: string }).status, "flagged");

      const after = await client.callTool({
        name: "list_invoices",
        arguments: { status: "pending" },
      });
      const pendingIds = (data(after).invoices as { id: string }[]).map((invoice) => invoice.id);
      assert.deepEqual(pendingIds.sort(), ["inv_apex", "inv_meridian"]);

      const badGl = await client.callTool({
        name: "decide_invoice",
        arguments: { id: "inv_apex", decision: "approve", glCategory: "Pets" },
      });
      assert.equal(badGl.isError, true);
      assert.match(text(badGl), /Unknown GL category/);

      const reset = await client.callTool({ name: "reset_demo_data", arguments: {} });
      const restored = data(reset).invoices as { id: string; status: string; glCategory: string }[];
      const northwind = restored.find((invoice) => invoice.id === "inv_northwind");
      assert.equal(northwind?.status, "pending");
      assert.equal(northwind?.glCategory, "Office Supplies");
      assert.equal(store.get("inv_helios")?.status, "pending");
    });
  });
});

describe("cli", () => {
  it("defaults to stdio and accepts an HTTP port", () => {
    assert.equal(parseArgs([]).http, false);
    const previousPort = process.env.PORT;
    delete process.env.PORT;
    try {
      assert.equal(parseArgs([]).port, 3002);
    } finally {
      if (previousPort === undefined) delete process.env.PORT;
      else process.env.PORT = previousPort;
    }
    assert.equal(parseArgs(["--stdio"]).http, false);
    const http = parseArgs(["--http", "--port", "43117"]);
    assert.equal(http.http, true);
    assert.equal(http.port, 43117);
    assert.equal(parseArgs(["--port=3002", "--http"]).port, 3002);
  });
});
