export const GL_CATEGORIES = [
  "Office Supplies",
  "Software & Cloud",
  "Travel & Meals",
  "Professional Services",
  "Facilities & Equipment",
  "Marketing",
  "Employee Reimbursement",
] as const;

export type GlCategory = (typeof GL_CATEGORIES)[number];

export const APPROVAL_THRESHOLD_CENTS = 250_000;

export const COMPANY = {
  name: "Northstar Analytics",
  address: "400 Market Street, Suite 1200, San Francisco, CA",
} as const;

export type InvoiceStatus = "pending" | "approved" | "rejected" | "flagged";

export type Decision = "approve" | "reject" | "flag";

export type FlagCode =
  | "po_mismatch"
  | "possible_duplicate"
  | "over_threshold"
  | "missing_receipt"
  | "tax_variance"
  | "policy_exception";

export type Severity = "info" | "warning" | "critical";

export interface ExceptionFlag {
  code: FlagCode;
  label: string;
  severity: Severity;
  detail: string;
}

export interface LineItem {
  description: string;
  quantity: number;
  unitPriceCents: number;
  amountCents: number;
}

export interface Invoice {
  id: string;
  kind: "invoice" | "expense";
  vendor: string;
  vendorLocation: string;
  invoiceNumber: string;
  submittedBy: string;
  submittedAt: string;
  dueDate: string;
  status: InvoiceStatus;
  glCategory: GlCategory;
  glOverridden: boolean;
  poNumber: string | null;
  poAuthorizedCents: number | null;
  costCenter: string;
  paymentTerms: string;
  memo: string;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  lineItems: LineItem[];
  flags: ExceptionFlag[];
  receiptPresent: boolean;
  reviewerNote: string | null;
  decidedAt: string | null;
}

export interface DeskSummary {
  pendingCount: number;
  pendingTotalCents: number;
  exceptionCount: number;
  approvedCount: number;
  rejectedCount: number;
  flaggedCount: number;
  totalCount: number;
}

export interface ListFilter {
  status?: InvoiceStatus | "all";
  severity?: Severity;
  vendor?: string;
  query?: string;
  attentionOnly?: boolean;
}

export type QueueFilter = "all" | "attention" | InvoiceStatus;
