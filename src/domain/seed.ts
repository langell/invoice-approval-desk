import { addDays, atHour, taxCents } from "./money.js";
import {
  APPROVAL_THRESHOLD_CENTS,
  type Invoice,
} from "./types.js";

function line(
  description: string,
  quantity: number,
  unitPriceCents: number,
): Invoice["lineItems"][number] {
  return {
    description,
    quantity,
    unitPriceCents,
    amountCents: quantity * unitPriceCents,
  };
}

function sum(items: Invoice["lineItems"]): number {
  return items.reduce((total, item) => total + item.amountCents, 0);
}

export function createSeed(now: Date): Invoice[] {
  const heliosLines = [
    line("Platform subscription — November", 1, 320_000),
    line("Compute overage, us-west-2", 1, 108_000),
  ];
  const heliosSubtotal = sum(heliosLines);

  const meridianLines = [line("Outside counsel retainer — Q4", 1, 675_000)];

  const apexLines = [
    line("18×24 campaign posters", 500, 396),
    line("Rush production", 1, 16_000),
  ];

  const mayaLines = [line("Client dinner — Lumen Bistro", 1, 18_640)];

  const northwindLines = [
    line("Case of copy paper", 6, 4_250),
    line("Black toner cartridge", 2, 8_600),
    line("Hanging file kit", 4, 1_875),
    line("Quarterly wall planner", 3, 6_400),
  ];
  const northwindSubtotal = sum(northwindLines);
  const northwindTax = taxCents(northwindSubtotal, 825);

  const harborLines = [
    line("Scissor lift rental, 3 days", 3, 42_000),
    line("Delivery and pickup", 1, 18_000),
  ];
  const harborSubtotal = sum(harborLines);
  const harborTaxCharged = taxCents(harborSubtotal, 950);
  const harborTaxExpected = taxCents(harborSubtotal, 825);

  const greenlineLines = [
    line("All-hands lunch, plated", 36, 2_800),
    line("Service charge", 1, 12_000),
  ];
  const greenlineSubtotal = sum(greenlineLines);
  const greenlineTax = taxCents(greenlineSubtotal, 825);

  const jordanLines = [line("Wireless noise-cancelling headphones", 1, 34_999)];

  const invoices: Invoice[] = [
    {
      id: "inv_helios",
      kind: "invoice",
      vendor: "Helios Cloud Inc.",
      vendorLocation: "Seattle, WA",
      invoiceNumber: "INV-20911",
      submittedBy: "Priya Shah, IT",
      submittedAt: addDays(now, -6),
      dueDate: addDays(now, -4),
      status: "pending",
      glCategory: "Software & Cloud",
      glOverridden: false,
      poNumber: "PO-7781",
      poAuthorizedCents: 390_000,
      costCenter: "CC-410 Cloud",
      paymentTerms: "Net 15",
      memo: "November platform invoice includes an unplanned compute overage.",
      subtotalCents: heliosSubtotal,
      taxCents: 0,
      totalCents: heliosSubtotal,
      lineItems: heliosLines,
      flags: [
        {
          code: "po_mismatch",
          label: "PO mismatch",
          severity: "critical",
          detail: `PO-7781 authorized $3,900.00. This invoice bills ${formatPlain(heliosSubtotal)}, which is ${formatPlain(heliosSubtotal - 390_000)} over the purchase order. Confirm the overage with IT before paying.`,
        },
      ],
      receiptPresent: true,
      reviewerNote: null,
      decidedAt: null,
    },
    {
      id: "inv_meridian",
      kind: "invoice",
      vendor: "Meridian Counsel LLP",
      vendorLocation: "Chicago, IL",
      invoiceNumber: "INV-5520",
      submittedBy: "Elena Voss, Legal",
      submittedAt: addDays(now, -11),
      dueDate: addDays(now, 14),
      status: "pending",
      glCategory: "Professional Services",
      glOverridden: false,
      poNumber: null,
      poAuthorizedCents: null,
      costCenter: "CC-120 Legal",
      paymentTerms: "Due on receipt",
      memo: "Quarterly retainer. No purchase order was opened for this engagement.",
      subtotalCents: 675_000,
      taxCents: 0,
      totalCents: 675_000,
      lineItems: meridianLines,
      flags: [
        {
          code: "over_threshold",
          label: "Over $2,500",
          severity: "critical",
          detail: `Invoice total is ${formatPlain(675_000)}. Northstar policy requires controller review above ${formatPlain(APPROVAL_THRESHOLD_CENTS)} when no purchase order is on file.`,
        },
      ],
      receiptPresent: true,
      reviewerNote: null,
      decidedAt: null,
    },
    {
      id: "inv_apex",
      kind: "invoice",
      vendor: "Apex Print Studio",
      vendorLocation: "Oakland, CA",
      invoiceNumber: "INV-18804",
      submittedBy: "Chris Adelayo, Brand",
      submittedAt: addDays(now, -2),
      dueDate: addDays(now, 8),
      status: "pending",
      glCategory: "Marketing",
      glOverridden: false,
      poNumber: "PO-5520",
      poAuthorizedCents: 214_000,
      costCenter: "CC-220 Brand",
      paymentTerms: "Net 30",
      memo: "Spring campaign posters. Vendor says this is a second print run.",
      subtotalCents: sum(apexLines),
      taxCents: 0,
      totalCents: sum(apexLines),
      lineItems: apexLines,
      flags: [
        {
          code: "possible_duplicate",
          label: "Possible duplicate",
          severity: "warning",
          detail:
            "Same vendor, same $2,140.00 total, and the same poster SKU as paid invoice INV-18790 from 18 days ago. Confirm this is a second run and not a rebilled original.",
        },
      ],
      receiptPresent: true,
      reviewerNote: null,
      decidedAt: null,
    },
    {
      id: "exp_maya",
      kind: "expense",
      vendor: "Lumen Bistro",
      vendorLocation: "San Francisco, CA",
      invoiceNumber: "EXP-3381",
      submittedBy: "Maya Chen, Field Marketing",
      submittedAt: addDays(now, -3),
      dueDate: addDays(now, 3),
      status: "pending",
      glCategory: "Travel & Meals",
      glOverridden: false,
      poNumber: null,
      poAuthorizedCents: null,
      costCenter: "CC-220 Brand",
      paymentTerms: "Employee reimbursement",
      memo: "Dinner with Helios renewal stakeholders. The itemized receipt was not uploaded.",
      subtotalCents: sum(mayaLines),
      taxCents: 0,
      totalCents: sum(mayaLines),
      lineItems: mayaLines,
      flags: [
        {
          code: "missing_receipt",
          label: "Missing receipt",
          severity: "warning",
          detail:
            "Expense policy requires an itemized receipt for meals over $75. Only the card charge is attached. Ask Maya to upload the receipt before approving.",
        },
      ],
      receiptPresent: false,
      reviewerNote: null,
      decidedAt: null,
    },
    {
      id: "inv_northwind",
      kind: "invoice",
      vendor: "Northwind Paper Co.",
      vendorLocation: "Portland, OR",
      invoiceNumber: "INV-10482",
      submittedBy: "Office operations",
      submittedAt: addDays(now, -1),
      dueDate: addDays(now, 11),
      status: "pending",
      glCategory: "Office Supplies",
      glOverridden: false,
      poNumber: "PO-4419",
      poAuthorizedCents: northwindSubtotal + northwindTax,
      costCenter: "CC-010 Operations",
      paymentTerms: "Net 30",
      memo: "Restock for the Market Street office. Purchase order matches the invoice total.",
      subtotalCents: northwindSubtotal,
      taxCents: northwindTax,
      totalCents: northwindSubtotal + northwindTax,
      lineItems: northwindLines,
      flags: [],
      receiptPresent: true,
      reviewerNote: null,
      decidedAt: null,
    },
    {
      id: "inv_harbor",
      kind: "invoice",
      vendor: "Harbor & Co. Equipment",
      vendorLocation: "Austin, TX",
      invoiceNumber: "INV-7733",
      submittedBy: "Facilities",
      submittedAt: addDays(now, -9),
      dueDate: addDays(now, 7),
      status: "flagged",
      glCategory: "Facilities & Equipment",
      glOverridden: false,
      poNumber: "PO-6104",
      poAuthorizedCents: harborSubtotal + harborTaxExpected,
      costCenter: "CC-330 Facilities",
      paymentTerms: "Net 30",
      memo: "Lift rental for the Austin suite buildout.",
      subtotalCents: harborSubtotal,
      taxCents: harborTaxCharged,
      totalCents: harborSubtotal + harborTaxCharged,
      lineItems: harborLines,
      flags: [
        {
          code: "tax_variance",
          label: "Tax variance",
          severity: "warning",
          detail: `Vendor charged 9.5% sales tax (${formatPlain(harborTaxCharged)}). The Austin job site is 8.25% (${formatPlain(harborTaxExpected)}). The difference is ${formatPlain(harborTaxCharged - harborTaxExpected)}. Hold until Harbor reissues the invoice.`,
        },
      ],
      receiptPresent: true,
      reviewerNote: "Asked the vendor for a revised invoice at 8.25%.",
      decidedAt: atHour(now, -6, 11),
    },
    {
      id: "inv_greenline",
      kind: "invoice",
      vendor: "Greenline Catering",
      vendorLocation: "San Francisco, CA",
      invoiceNumber: "INV-4410",
      submittedBy: "People team",
      submittedAt: addDays(now, -14),
      dueDate: addDays(now, -10),
      status: "approved",
      glCategory: "Travel & Meals",
      glOverridden: false,
      poNumber: "PO-3901",
      poAuthorizedCents: greenlineSubtotal + greenlineTax,
      costCenter: "CC-050 People",
      paymentTerms: "Net 15",
      memo: "December all-hands lunch. Headcount matches the RSVP list.",
      subtotalCents: greenlineSubtotal,
      taxCents: greenlineTax,
      totalCents: greenlineSubtotal + greenlineTax,
      lineItems: greenlineLines,
      flags: [],
      receiptPresent: true,
      reviewerNote: "Approved. Menu and headcount match the all-hands plan.",
      decidedAt: atHour(now, -12, 16),
    },
    {
      id: "exp_jordan",
      kind: "expense",
      vendor: "Jordan Hale",
      vendorLocation: "Remote — Denver, CO",
      invoiceNumber: "EXP-2204",
      submittedBy: "Jordan Hale, Engineering",
      submittedAt: addDays(now, -12),
      dueDate: addDays(now, -5),
      status: "rejected",
      glCategory: "Employee Reimbursement",
      glOverridden: false,
      poNumber: null,
      poAuthorizedCents: null,
      costCenter: "CC-500 Engineering",
      paymentTerms: "Employee reimbursement",
      memo: "Headphones purchased on a corporate card during a home-office refresh.",
      subtotalCents: sum(jordanLines),
      taxCents: 0,
      totalCents: sum(jordanLines),
      lineItems: jordanLines,
      flags: [
        {
          code: "policy_exception",
          label: "Policy exception",
          severity: "critical",
          detail:
            "Personal peripheral over $150. Policy 4.2 requires a pre-approved equipment request. The receipt is attached, but the purchase is not a business expense.",
        },
      ],
      receiptPresent: true,
      reviewerNote:
        "Declined. Personal equipment needs a pre-approved request under policy 4.2.",
      decidedAt: atHour(now, -8, 9),
    },
  ];

  return invoices;
}

function formatPlain(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}
