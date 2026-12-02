import type { CallToolResult } from "@modelcontextprotocol/client";
import type { DeskSummary, Invoice, QueueFilter } from "../domain/types.js";

export interface ToolPayload {
  summary?: DeskSummary;
  invoices?: Invoice[];
  invoice?: Invoice;
  initialFilter?: {
    status?: string;
    attentionOnly?: boolean;
  };
}

export function textOf(result: CallToolResult): string {
  return result.content
    .map((block) => (block.type === "text" ? block.text : ""))
    .filter((text) => text.length > 0)
    .join("\n");
}

export function payloadOf(result: CallToolResult): ToolPayload | null {
  const value = result.structuredContent;
  if (!value || typeof value !== "object") return null;
  return value as ToolPayload;
}

export function pillFromFilter(filter: ToolPayload["initialFilter"]): QueueFilter | null {
  if (!filter) return null;
  if (filter.attentionOnly) return "attention";
  if (
    filter.status === "pending" ||
    filter.status === "approved" ||
    filter.status === "rejected"
  ) {
    return filter.status;
  }
  if (filter.status === "flagged") return "attention";
  if (filter.status === "all") return "all";
  return null;
}
