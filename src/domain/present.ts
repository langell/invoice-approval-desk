import { formatDate, formatMoney, isOverdue } from "./money.js";
import type { DeskSummary, Invoice } from "./types.js";

export function decisionLabel(status: Invoice["status"]): string {
  if (status === "approved") return "Approved";
  if (status === "rejected") return "Rejected";
  if (status === "flagged") return "Flagged for follow-up";
  return "Left pending";
}

export function summaryLine(summary: DeskSummary): string {
  return [
    `${summary.pendingCount} pending (${formatMoney(summary.pendingTotalCents)})`,
    `${summary.exceptionCount} with open exceptions`,
    `${summary.approvedCount} approved`,
    `${summary.rejectedCount} rejected`,
    `${summary.flaggedCount} flagged for follow-up`,
  ].join(", ");
}

export function invoiceLine(invoice: Invoice, today = new Date()): string {
  const flags = invoice.flags.map((flag) => flag.label).join(", ");
  const due = isOverdue(invoice.dueDate, invoice.status, today)
    ? `overdue ${formatDate(invoice.dueDate)}`
    : `due ${formatDate(invoice.dueDate)}`;
  const flagText = flags ? ` — ${flags}` : "";
  return `${invoice.invoiceNumber} ${invoice.vendor} — ${formatMoney(invoice.totalCents)} — ${invoice.status} — ${due}${flagText}`;
}

export function queueText(options: {
  title: string;
  summary: DeskSummary;
  invoices: Invoice[];
  today?: Date;
  note?: string;
}): string {
  const today = options.today ?? new Date();
  const lines = [
    options.title,
    summaryLine(options.summary) + ".",
  ];
  if (options.note) lines.push(options.note);
  if (options.invoices.length === 0) {
    lines.push("No items match this filter.");
  } else {
    lines.push("Items:");
    for (const invoice of options.invoices) {
      lines.push(`- ${invoiceLine(invoice, today)}`);
    }
  }
  return lines.join("\n");
}

export function invoiceDetailText(invoice: Invoice, today = new Date()): string {
  const lines = [
    `${invoice.kind === "expense" ? "Expense" : "Invoice"} ${invoice.invoiceNumber} from ${invoice.vendor} (${invoice.vendorLocation}).`,
    `Status: ${invoice.status}. Total ${formatMoney(invoice.totalCents)}. GL category ${invoice.glCategory}. ${isOverdue(invoice.dueDate, invoice.status, today) ? "Overdue" : "Due"} ${formatDate(invoice.dueDate)}.`,
    `Submitted by ${invoice.submittedBy}. Cost center ${invoice.costCenter}. Terms: ${invoice.paymentTerms}.`,
    invoice.poNumber
      ? `PO ${invoice.poNumber}${invoice.poAuthorizedCents != null ? ` authorized ${formatMoney(invoice.poAuthorizedCents)}` : ""}.`
      : "No purchase order on file.",
    invoice.receiptPresent ? "Receipt is attached." : "Receipt is missing.",
    "Line items:",
    ...invoice.lineItems.map(
      (item) =>
        `- ${item.description}: ${item.quantity} × ${formatMoney(item.unitPriceCents)} = ${formatMoney(item.amountCents)}`,
    ),
    `Subtotal ${formatMoney(invoice.subtotalCents)}, tax ${formatMoney(invoice.taxCents)}, total ${formatMoney(invoice.totalCents)}.`,
  ];
  if (invoice.flags.length === 0) {
    lines.push("No exception flags.");
  } else {
    lines.push("Exceptions:");
    for (const flag of invoice.flags) {
      lines.push(`- ${flag.label} (${flag.severity}): ${flag.detail}`);
    }
  }
  if (invoice.reviewerNote) lines.push(`Reviewer note: ${invoice.reviewerNote}`);
  lines.push(invoice.memo);
  return lines.join("\n");
}

export function decisionText(options: {
  invoice: Invoice;
  summary: DeskSummary;
  decision: "approve" | "reject" | "flag";
}): string {
  const verb =
    options.decision === "approve"
      ? "Approved"
      : options.decision === "reject"
        ? "Rejected"
        : "Flagged";
  const note = options.invoice.reviewerNote
    ? ` Note: "${options.invoice.reviewerNote}"`
    : "";
  const gl = options.invoice.glOverridden
    ? ` GL category overridden to ${options.invoice.glCategory}.`
    : ` GL category ${options.invoice.glCategory}.`;
  return `${verb} ${options.invoice.invoiceNumber} ${options.invoice.vendor} for ${formatMoney(options.invoice.totalCents)}.${gl}${note} Queue now: ${summaryLine(options.summary)}.`;
}

export function modelContext(options: {
  summary: DeskSummary;
  selected: Invoice | null;
  lastAction?: string;
}): string {
  const lines = [
    "Invoice approval desk (sample data, in memory only).",
    options.lastAction ? `Last action: ${options.lastAction}` : "Reviewer is looking at the queue.",
    summaryLine(options.summary) + ".",
  ];
  if (options.selected) {
    const flags =
      options.selected.flags.map((flag) => flag.label).join(", ") || "none";
    lines.push(
      `Selected ${options.selected.invoiceNumber} from ${options.selected.vendor}, ${formatMoney(options.selected.totalCents)}, status ${options.selected.status}, GL ${options.selected.glCategory}. Flags: ${flags}.`,
    );
  } else {
    lines.push("No invoice is selected.");
  }
  return lines.join("\n");
}
