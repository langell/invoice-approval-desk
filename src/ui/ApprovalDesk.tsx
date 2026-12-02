import { useEffect, useMemo, useState } from "react";
import { formatDate, formatDateTime, formatMoney, isOverdue } from "../domain/money.js";
import { needsAttention, topSeverity } from "../domain/store.js";
import {
  COMPANY,
  GL_CATEGORIES,
  type Decision,
  type Invoice,
  type QueueFilter,
} from "../domain/types.js";
import type { DeskSummary } from "../domain/types.js";

export interface DeskActions {
  mode: "live" | "preview";
  invoices: Invoice[];
  summary: DeskSummary;
  loading: boolean;
  busy: boolean;
  error: string | null;
  status: string | null;
  initialFilter?: QueueFilter;
  displayMode?: string;
  canExpand: boolean;
  onDecide: (input: {
    id: string;
    decision: Decision;
    note: string;
    glCategory: string;
  }) => Promise<void>;
  onReset: () => Promise<void>;
  onAsk: (invoice: Invoice, glCategory: string, note: string) => Promise<void>;
  onRetry: () => Promise<void>;
  onToggleExpand: () => Promise<void>;
}

const PILLS = [
  { id: "all", label: "All" },
  { id: "attention", label: "Needs Attention" },
  { id: "pending", label: "Pending" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Rejected" },
] as const;

type PillId = (typeof PILLS)[number]["id"];

export function ApprovalDesk({
  mode,
  invoices,
  summary,
  loading,
  busy,
  error,
  status,
  initialFilter = "all",
  displayMode,
  canExpand,
  onDecide,
  onReset,
  onAsk,
  onRetry,
  onToggleExpand,
}: DeskActions) {
  const [filter, setFilter] = useState<QueueFilter>(initialFilter);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [glCategory, setGlCategory] = useState<string>(GL_CATEGORIES[0]);
  const [note, setNote] = useState("");

  useEffect(() => {
    setFilter(initialFilter);
  }, [initialFilter]);

  const visible = useMemo(
    () => invoices.filter((invoice) => matchesPill(invoice, filter)),
    [invoices, filter],
  );

  const selected = visible.find((invoice) => invoice.id === selectedId) ?? visible[0] ?? null;

  const draftKey = selected
    ? `${selected.id}|${selected.status}|${selected.glCategory}|${selected.reviewerNote ?? ""}|${selected.decidedAt ?? ""}`
    : "";

  useEffect(() => {
    if (!selected) return;
    setGlCategory(selected.glCategory);
    setNote(selected.reviewerNote ?? "");
  }, [draftKey]);

  const counts = useMemo(() => countPills(invoices), [invoices]);

  return (
    <main className={`desk${displayMode === "fullscreen" ? " is-fullscreen" : ""}`}>
      <header className="top">
        <div className="brand">
          <span className="mark" aria-hidden="true" />
          <div>
            <p className="kicker">{COMPANY.name}</p>
            <h1>Approval desk</h1>
          </div>
        </div>
        <div className="top-actions">
          <p className="mode">
            {mode === "preview"
              ? "Preview · decisions stay in this page"
              : "Sample queue · nothing is sent to an accounting system"}
          </p>
          {canExpand ? (
            <button type="button" className="ghost" onClick={() => void onToggleExpand()} disabled={busy}>
              {displayMode === "fullscreen" ? "Exit full screen" : "Full screen"}
            </button>
          ) : null}
          <button type="button" className="ghost" onClick={() => void onReset()} disabled={busy || loading}>
            Reset demo
          </button>
        </div>
      </header>

      <section className="summary" aria-label="Queue summary">
        <Stat label="Pending" value={String(summary.pendingCount)} testId="summary-pending" />
        <Stat
          label="Total pending"
          value={formatMoney(summary.pendingTotalCents)}
          testId="summary-amount"
        />
        <Stat label="Exceptions" value={String(summary.exceptionCount)} testId="summary-exceptions" />
        <Stat label="Approved" value={String(summary.approvedCount)} testId="summary-approved" />
        <Stat label="Rejected" value={String(summary.rejectedCount)} testId="summary-rejected" />
      </section>

      <div className="pills" role="toolbar" aria-label="Filter the queue">
        {PILLS.map((pill) => (
          <button
            key={pill.id}
            type="button"
            className={filter === pill.id ? "pill is-on" : "pill"}
            aria-pressed={filter === pill.id}
            onClick={() => setFilter(pill.id)}
          >
            {pill.label}
            <span>{counts[pill.id]}</span>
          </button>
        ))}
      </div>

      {error ? (
        <div className="banner error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => void onRetry()}>
            Try again
          </button>
        </div>
      ) : null}

      {loading ? (
        <p className="loading" role="status">
          Opening the approval queue…
        </p>
      ) : (
        <div className="workspace">
          <section className="queue" aria-label="Invoices and expenses" data-testid="queue">
            {visible.length === 0 ? (
              <p className="empty">Nothing in this view. Choose All, or reset the demo data.</p>
            ) : (
              <ul>
                {visible.map((invoice) => {
                  const active = selected?.id === invoice.id;
                  const severity = topSeverity(invoice);
                  return (
                    <li key={invoice.id}>
                      <button
                        type="button"
                        className={`queue-item sev-${severity ?? "none"}${active ? " is-active" : ""}`}
                        aria-current={active ? "true" : undefined}
                        onClick={() => setSelectedId(invoice.id)}
                      >
                        <span className="queue-main">
                          <span className="vendor">{invoice.vendor}</span>
                          <span className="amount">{formatMoney(invoice.totalCents)}</span>
                        </span>
                        <span className="queue-meta">
                          {invoice.invoiceNumber}
                          <span aria-hidden="true"> · </span>
                          {isOverdue(invoice.dueDate, invoice.status, new Date())
                            ? `Overdue ${formatDate(invoice.dueDate)}`
                            : `Due ${formatDate(invoice.dueDate)}`}
                        </span>
                        <span className="badges">
                          <StatusBadge status={invoice.status} />
                          {invoice.flags.map((flag) => (
                            <span key={flag.code} className={`badge flag ${flag.severity}`}>
                              {flag.label}
                            </span>
                          ))}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="detail" data-testid="detail" aria-live="polite">
            {selected ? (
              <InvoiceDetail
                invoice={selected}
                glCategory={glCategory}
                note={note}
                busy={busy}
                onGlCategory={setGlCategory}
                onNote={setNote}
                onDecide={(decision) =>
                  void onDecide({
                    id: selected.id,
                    decision,
                    note,
                    glCategory,
                  })
                }
                onAsk={() => void onAsk(selected, glCategory, note)}
              />
            ) : (
              <p className="empty">Select an invoice to review the document, exceptions, and coding.</p>
            )}
          </section>
        </div>
      )}

      {status ? (
        <p className="status-line" role="status" data-testid="status-line">
          {status}
        </p>
      ) : null}
    </main>
  );
}

function Stat({ label, value, testId }: { label: string; value: string; testId: string }) {
  return (
    <article className="stat">
      <p>{label}</p>
      <strong data-testid={testId}>{value}</strong>
    </article>
  );
}

function StatusBadge({ status }: { status: Invoice["status"] }) {
  const label =
    status === "pending"
      ? "Pending"
      : status === "approved"
        ? "Approved"
        : status === "rejected"
          ? "Rejected"
          : "Flagged";
  return <span className={`badge status ${status}`}>{label}</span>;
}

function InvoiceDetail({
  invoice,
  glCategory,
  note,
  busy,
  onGlCategory,
  onNote,
  onDecide,
  onAsk,
}: {
  invoice: Invoice;
  glCategory: string;
  note: string;
  busy: boolean;
  onGlCategory: (value: string) => void;
  onNote: (value: string) => void;
  onDecide: (decision: Decision) => void;
  onAsk: () => void;
}) {
  const overdue = isOverdue(invoice.dueDate, invoice.status, new Date());
  return (
    <>
      <article className="paper">
        <div className="doc-head">
          <div>
            <p className="doc-kicker">{invoice.kind === "expense" ? "Expense report" : "Invoice"}</p>
            <h2>{invoice.vendor}</h2>
            <p>{invoice.vendorLocation}</p>
          </div>
          <div className="doc-side">
            <div className={`stamp ${invoice.status}`}>{stampLabel(invoice.status)}</div>
            <dl>
            <div>
              <dt>Number</dt>
              <dd>{invoice.invoiceNumber}</dd>
            </div>
            <div>
              <dt>{overdue ? "Overdue" : "Due"}</dt>
              <dd>{formatDate(invoice.dueDate)}</dd>
            </div>
            <div>
              <dt>Terms</dt>
              <dd>{invoice.paymentTerms}</dd>
            </div>
          </dl>
          </div>
        </div>
        <div className="parties">
          <p>
            <span>Bill to</span>
            {COMPANY.name}
            <br />
            {COMPANY.address}
          </p>
          <p>
            <span>Submitted by</span>
            {invoice.submittedBy}
            <br />
            {formatDate(invoice.submittedAt)} · {invoice.costCenter}
          </p>
          <p>
            <span>Purchase order</span>
            {invoice.poNumber ?? "None on file"}
            {invoice.poAuthorizedCents != null ? (
              <>
                <br />
                Authorized {formatMoney(invoice.poAuthorizedCents)}
              </>
            ) : null}
          </p>
        </div>
        <div className="lines">
          <div className="line line-head">
            <span>Description</span>
            <span>Qty</span>
            <span>Rate</span>
            <span>Amount</span>
          </div>
          {invoice.lineItems.map((item) => (
            <div className="line" key={item.description}>
              <span>{item.description}</span>
              <span className="qty">{item.quantity}</span>
              <span className="rate">{formatMoney(item.unitPriceCents)}</span>
              <span className="amt">{formatMoney(item.amountCents)}</span>
              <span className="meta">
                {item.quantity} × {formatMoney(item.unitPriceCents)}
              </span>
            </div>
          ))}
        </div>
        <div className="totals">
          <p>
            <span>Subtotal</span>
            {formatMoney(invoice.subtotalCents)}
          </p>
          <p>
            <span>Tax</span>
            {formatMoney(invoice.taxCents)}
          </p>
          <p className="grand">
            <span>Total</span>
            {formatMoney(invoice.totalCents)}
          </p>
        </div>
        <p className="memo">{invoice.memo}</p>
        <div className={invoice.receiptPresent ? "receipt yes" : "receipt no"}>
          {invoice.receiptPresent
            ? "Receipt image on file. This demo shows the coded document instead of a scan."
            : "No receipt attached. Policy needs an itemized receipt before this can be paid."}
        </div>
        {invoice.decidedAt ? (
          <p className="decided">Last decision {formatDateTime(invoice.decidedAt)}</p>
        ) : null}
      </article>

      <div className="callouts">
        {invoice.flags.length === 0 ? (
          <p className="callout clean">No exceptions. The purchase order, tax, and receipt all line up.</p>
        ) : (
          invoice.flags.map((flag) => (
            <article key={flag.code} className={`callout ${flag.severity}`}>
              <h3>{flag.label}</h3>
              <p>{flag.detail}</p>
            </article>
          ))
        )}
      </div>

      <form
        className="actions"
        onSubmit={(event) => {
          event.preventDefault();
        }}
      >
        <label>
          GL category
          <select
            value={glCategory}
            onChange={(event) => onGlCategory(event.target.value)}
            disabled={busy}
          >
            {GL_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
          {invoice.glOverridden ? <small>Overridden during review</small> : null}
        </label>
        <label>
          Reviewer note
          <textarea
            value={note}
            maxLength={500}
            rows={3}
            placeholder="Why you approved, rejected, or flagged this"
            onChange={(event) => onNote(event.target.value)}
            disabled={busy}
          />
        </label>
        <div className="buttons">
          <button
            type="button"
            className="approve"
            data-testid="approve"
            disabled={busy}
            onClick={() => onDecide("approve")}
          >
            Approve
          </button>
          <button
            type="button"
            className="reject"
            data-testid="reject"
            disabled={busy}
            onClick={() => onDecide("reject")}
          >
            Reject
          </button>
          <button
            type="button"
            className="flag"
            data-testid="flag"
            disabled={busy}
            onClick={() => onDecide("flag")}
          >
            Flag for Follow-up
          </button>
          <button type="button" className="ask" data-testid="ask" disabled={busy} onClick={onAsk}>
            Ask about this invoice
          </button>
        </div>
      </form>
    </>
  );
}

function stampLabel(status: Invoice["status"]): string {
  if (status === "approved") return "Approved";
  if (status === "rejected") return "Rejected";
  if (status === "flagged") return "Follow-up";
  return "Pending";
}

function matchesPill(invoice: Invoice, filter: QueueFilter): boolean {
  if (filter === "all") return true;
  if (filter === "attention") return needsAttention(invoice);
  return invoice.status === filter;
}

function countPills(invoices: Invoice[]): Record<PillId, number> {
  return {
    all: invoices.length,
    attention: invoices.filter((invoice) => needsAttention(invoice)).length,
    pending: invoices.filter((invoice) => invoice.status === "pending").length,
    approved: invoices.filter((invoice) => invoice.status === "approved").length,
    rejected: invoices.filter((invoice) => invoice.status === "rejected").length,
  };
}
