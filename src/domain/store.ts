import { createSeed } from "./seed.js";
import {
  GL_CATEGORIES,
  type Decision,
  type DeskSummary,
  type GlCategory,
  type Invoice,
  type InvoiceStatus,
  type ListFilter,
  type Severity,
} from "./types.js";

const SEVERITY_RANK: Record<Severity, number> = {
  info: 1,
  warning: 2,
  critical: 3,
};

export class DeskError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DeskError";
  }
}

export function needsAttention(invoice: Invoice): boolean {
  return (
    (invoice.status === "pending" || invoice.status === "flagged") &&
    invoice.flags.length > 0
  );
}

export function topSeverity(invoice: Invoice): Severity | null {
  let best: Severity | null = null;
  for (const flag of invoice.flags) {
    if (!best || SEVERITY_RANK[flag.severity] > SEVERITY_RANK[best]) {
      best = flag.severity;
    }
  }
  return best;
}

export function isGlCategory(value: string): value is GlCategory {
  return (GL_CATEGORIES as readonly string[]).includes(value);
}

export function summarize(invoices: readonly Invoice[]): DeskSummary {
  let pendingCount = 0;
  let pendingTotalCents = 0;
  let exceptionCount = 0;
  let approvedCount = 0;
  let rejectedCount = 0;
  let flaggedCount = 0;

  for (const invoice of invoices) {
    if (invoice.status === "pending") {
      pendingCount += 1;
      pendingTotalCents += invoice.totalCents;
    } else if (invoice.status === "approved") {
      approvedCount += 1;
    } else if (invoice.status === "rejected") {
      rejectedCount += 1;
    } else if (invoice.status === "flagged") {
      flaggedCount += 1;
    }
    if (needsAttention(invoice)) exceptionCount += 1;
  }

  return {
    pendingCount,
    pendingTotalCents,
    exceptionCount,
    approvedCount,
    rejectedCount,
    flaggedCount,
    totalCount: invoices.length,
  };
}

export function filterInvoices(
  invoices: readonly Invoice[],
  filter: ListFilter = {},
): Invoice[] {
  const vendor = filter.vendor?.trim().toLowerCase();
  const query = filter.query?.trim().toLowerCase();

  return invoices.filter((invoice) => {
    if (filter.attentionOnly && !needsAttention(invoice)) return false;
    if (filter.status && filter.status !== "all" && invoice.status !== filter.status) {
      return false;
    }
    if (filter.severity && !invoice.flags.some((flag) => flag.severity === filter.severity)) {
      return false;
    }
    if (vendor && !invoice.vendor.toLowerCase().includes(vendor)) return false;
    if (query && !haystack(invoice).includes(query)) return false;
    return true;
  });
}

function haystack(invoice: Invoice): string {
  return [
    invoice.id,
    invoice.vendor,
    invoice.invoiceNumber,
    invoice.submittedBy,
    invoice.memo,
    invoice.glCategory,
    invoice.poNumber ?? "",
    invoice.costCenter,
  ]
    .join(" ")
    .toLowerCase();
}

const STATUS_FOR_DECISION: Record<Decision, InvoiceStatus> = {
  approve: "approved",
  reject: "rejected",
  flag: "flagged",
};

export class DeskStore {
  private items: Invoice[];

  constructor(private readonly now: () => Date = () => new Date()) {
    this.items = createSeed(this.now());
  }

  list(filter?: ListFilter): Invoice[] {
    return filterInvoices(this.items, filter).map(clone);
  }

  get(id: string): Invoice | undefined {
    const found = this.items.find((invoice) => invoice.id === id);
    return found ? clone(found) : undefined;
  }

  summary(): DeskSummary {
    return summarize(this.items);
  }

  decide(input: {
    id: string;
    decision: Decision;
    note?: string;
    glCategory?: string;
  }): Invoice {
    const invoice = this.items.find((item) => item.id === input.id);
    if (!invoice) {
      throw new DeskError(
        `No invoice with id "${input.id}". Call list_invoices to see the current queue.`,
      );
    }

    if (input.glCategory !== undefined && input.glCategory.trim() !== "") {
      const category = input.glCategory.trim();
      if (!isGlCategory(category)) {
        throw new DeskError(
          `Unknown GL category "${category}". Choose one of: ${GL_CATEGORIES.join(", ")}.`,
        );
      }
      if (category !== invoice.glCategory) {
        invoice.glCategory = category;
        invoice.glOverridden = true;
      }
    }

    if (input.note !== undefined) {
      const note = input.note.trim();
      if (note.length > 500) {
        throw new DeskError("Reviewer note must be 500 characters or fewer.");
      }
      invoice.reviewerNote = note.length > 0 ? note : null;
    }

    invoice.status = STATUS_FOR_DECISION[input.decision];
    invoice.decidedAt = this.now().toISOString();
    return clone(invoice);
  }

  reset(): void {
    this.items = createSeed(this.now());
  }
}

function clone(invoice: Invoice): Invoice {
  return structuredClone(invoice);
}

let shared: DeskStore | undefined;

export function getSharedStore(): DeskStore {
  shared ??= new DeskStore();
  return shared;
}
