import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import { McpServer, type CallToolResult } from "@modelcontextprotocol/server";
import { z } from "zod";
import {
  decisionText,
  invoiceDetailText,
  queueText,
  summaryLine,
} from "../domain/present.js";
import { DeskError, DeskStore, getSharedStore } from "../domain/store.js";
import {
  GL_CATEGORIES,
  type Decision,
  type InvoiceStatus,
  type ListFilter,
  type Severity,
} from "../domain/types.js";
import { readUiBundle } from "./ui-bundle.js";

export const SERVER_NAME = "invoice-approval-desk";
export const SERVER_VERSION = "1.0.0";
export const APPROVAL_UI_URI = "ui://invoice-desk/approval.html";

const SERVER_INSTRUCTIONS = `You are connected to the Northstar Analytics invoice and expense approval desk.
This is a local demo. The queue is sample data held in memory. No accounting system or login is attached.

Open the interactive desk with open_approval_desk. That tool renders the approval UI.
Use list_invoices and get_invoice to inspect items. Filter with status (pending, approved, rejected, flagged), attentionOnly, severity, vendor, or query.
When the reviewer asks to approve, reject, or flag an item, call decide_invoice with the invoice id, decision ("approve", "reject", or "flag"), an optional note, and an optional glCategory.
GL categories: ${GL_CATEGORIES.join(", ")}.
Call reset_demo_data to restore the original sample queue.
Do not invent invoice ids. Amounts in text are US dollars. Structured totals are integer cents.`;

const statusSchema = z
  .enum(["pending", "approved", "rejected", "flagged", "all"])
  .describe("Queue status to include. Omit or use all for every status.");

const severitySchema = z
  .enum(["info", "warning", "critical"])
  .describe("Keep items that have an exception of this severity.");

const listShape = {
  status: statusSchema.optional(),
  severity: severitySchema.optional(),
  vendor: z.string().optional().describe("Case-insensitive vendor name contains this text."),
  query: z
    .string()
    .optional()
    .describe("Match vendor, invoice number, submitter, memo, PO, cost center, or GL category."),
  attentionOnly: z
    .boolean()
    .optional()
    .describe("When true, only pending or flagged items that have exception flags."),
};

const uiMeta = {
  ui: {
    resourceUri: APPROVAL_UI_URI,
  },
} as const;

const resourceUiMeta = {
  ui: {
    csp: {
      connectDomains: [] as string[],
      resourceDomains: [] as string[],
      frameDomains: [] as string[],
    },
    prefersBorder: true,
  },
};

function ok(text: string, structuredContent: object): CallToolResult {
  return {
    content: [{ type: "text", text }],
    structuredContent: structuredContent as Record<string, unknown>,
  };
}

function fail(message: string): CallToolResult {
  return {
    isError: true,
    content: [{ type: "text", text: message }],
  };
}

function toFilter(args: {
  status?: InvoiceStatus | "all";
  severity?: Severity;
  vendor?: string;
  query?: string;
  attentionOnly?: boolean;
}): ListFilter {
  return {
    status: args.status,
    severity: args.severity,
    vendor: args.vendor,
    query: args.query,
    attentionOnly: args.attentionOnly,
  };
}

export function createApprovalServer(store: DeskStore = getSharedStore()): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    { instructions: SERVER_INSTRUCTIONS },
  );

  registerAppTool(
    server,
    "open_approval_desk",
    {
      title: "Open approval desk",
      description:
        "Open the interactive invoice and expense approval desk. Returns the queue summary and matching items, and renders the approval UI. Optional status, severity, and attentionOnly filters set the initial view.",
      inputSchema: z.object({
        status: listShape.status,
        severity: listShape.severity,
        attentionOnly: listShape.attentionOnly,
      }),
      annotations: {
        title: "Open approval desk",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      _meta: uiMeta,
    },
    async (args): Promise<CallToolResult> => {
      const filter = toFilter(args);
      const matches = store.list(filter);
      const summary = store.summary();
      const narrowed = Boolean(args.status && args.status !== "all") || Boolean(args.attentionOnly) || Boolean(args.severity);
      return ok(
        queueText({
          title: narrowed
            ? "Approval desk is open. The list below is the filtered view."
            : "Approval desk is open.",
          summary,
          invoices: matches,
          note: narrowed
            ? `Filter matched ${matches.length} of ${summary.totalCount} items. Summary counts above are for the whole queue.`
            : undefined,
        }),
        {
          summary,
          invoices: store.list(),
          matches,
          initialFilter: {
            status: args.status ?? "all",
            severity: args.severity ?? null,
            attentionOnly: Boolean(args.attentionOnly),
          },
        },
      );
    },
  );

  server.registerTool(
    "list_invoices",
    {
      title: "List invoices",
      description:
        "List sample invoices and expenses. Filter by status, severity, vendor, text query, or attentionOnly. Each item includes line items, totals in cents, and exception flags.",
      inputSchema: z.object(listShape),
      annotations: {
        title: "List invoices",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args): Promise<CallToolResult> => {
      const filter = toFilter(args);
      const invoices = store.list(filter);
      const summary = store.summary();
      return ok(
        queueText({
          title: `Listed ${invoices.length} item${invoices.length === 1 ? "" : "s"}.`,
          summary,
          invoices,
          note: "Summary counts are for the whole queue, not only this filter.",
        }),
        { summary, invoices, filter: args },
      );
    },
  );

  server.registerTool(
    "get_invoice",
    {
      title: "Get invoice",
      description:
        "Return one invoice or expense, including line items, purchase order, receipt status, reviewer note, and exception flags.",
      inputSchema: z.object({
        id: z.string().describe("Invoice id from list_invoices, such as inv_helios."),
      }),
      annotations: {
        title: "Get invoice",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ id }): Promise<CallToolResult> => {
      const invoice = store.get(id);
      if (!invoice) {
        return fail(
          `No invoice with id "${id}". Call list_invoices to see the current queue.`,
        );
      }
      return ok(invoiceDetailText(invoice), { invoice });
    },
  );

  server.registerTool(
    "decide_invoice",
    {
      title: "Decide invoice",
      description:
        "Approve, reject, or flag an invoice for follow-up. Optional reviewer note and GL category override. The in-memory demo queue updates immediately.",
      inputSchema: z.object({
        id: z.string().describe("Invoice id, such as inv_northwind."),
        decision: z
          .enum(["approve", "reject", "flag"])
          .describe("approve posts it, reject declines it, flag parks it for follow-up."),
        note: z.string().optional().describe("Reviewer note stored on the item. Max 500 characters."),
        glCategory: z
          .string()
          .optional()
          .describe(`Replacement GL category. One of: ${GL_CATEGORIES.join(", ")}.`),
      }),
      annotations: {
        title: "Decide invoice",
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ id, decision, note, glCategory }): Promise<CallToolResult> => {
      try {
        const invoice = store.decide({
          id,
          decision: decision as Decision,
          note,
          glCategory,
        });
        const summary = store.summary();
        return ok(decisionText({ invoice, summary, decision }), {
          invoice,
          summary,
          decision,
        });
      } catch (error) {
        if (error instanceof DeskError) return fail(error.message);
        throw error;
      }
    },
  );

  server.registerTool(
    "reset_demo_data",
    {
      title: "Reset demo data",
      description:
        "Restore the in-memory approval queue to the original sample invoices and expenses. Discards approve, reject, flag, note, and GL changes made during this session.",
      inputSchema: z.object({}),
      annotations: {
        title: "Reset demo data",
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (): Promise<CallToolResult> => {
      store.reset();
      const invoices = store.list();
      const summary = store.summary();
      return ok(
        `Demo queue restored. ${summaryLine(summary)}.`,
        { summary, invoices },
      );
    },
  );

  registerAppResource(
    server,
    "Approval desk",
    APPROVAL_UI_URI,
    {
      description:
        "Interactive invoice and expense approval desk. Bundled HTML with no external network calls.",
      _meta: resourceUiMeta,
    },
    async () => {
      const html = readUiBundle();
      return {
        contents: [
          {
            uri: APPROVAL_UI_URI,
            mimeType: RESOURCE_MIME_TYPE,
            text: html,
            _meta: resourceUiMeta,
          },
        ],
      };
    },
  );

  return server;
}
