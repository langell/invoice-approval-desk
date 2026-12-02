import { useState } from "react";
import { formatMoney } from "../domain/money.js";
import { DeskStore } from "../domain/store.js";
import type { Decision, Invoice } from "../domain/types.js";
import { ApprovalDesk } from "./ApprovalDesk.js";

export function PreviewDesk() {
  const [store] = useState(() => new DeskStore());
  const [invoices, setInvoices] = useState(() => store.list());
  const [summary, setSummary] = useState(() => store.summary());
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  function sync(message: string) {
    setInvoices(store.list());
    setSummary(store.summary());
    setStatus(message);
  }

  return (
    <ApprovalDesk
      mode="preview"
      invoices={invoices}
      summary={summary}
      loading={false}
      busy={busy}
      error={null}
      status={status}
      canExpand={false}
      onDecide={async ({ id, decision, note, glCategory }) => {
        setBusy(true);
        try {
          const invoice = store.decide({ id, decision, note, glCategory });
          sync(
            `${verb(decision)} ${invoice.invoiceNumber} · ${formatMoney(invoice.totalCents)} · ${invoice.glCategory}`,
          );
        } catch (error) {
          setStatus(error instanceof Error ? error.message : "Could not save that decision.");
        } finally {
          setBusy(false);
        }
      }}
      onReset={async () => {
        store.reset();
        sync("Demo queue restored.");
      }}
      onAsk={async (invoice, glCategory, note) => {
        const question = askText(invoice, glCategory, note);
        setStatus(
          `Preview only — a host would send this to the chat: “${question}”`,
        );
      }}
      onRetry={async () => {
        sync("Queue reloaded.");
      }}
      onToggleExpand={async () => {}}
    />
  );
}

function verb(decision: Decision): string {
  if (decision === "approve") return "Approved";
  if (decision === "reject") return "Rejected";
  return "Flagged";
}

export function askText(invoice: Invoice, glCategory: string, note: string): string {
  const flags =
    invoice.flags.length === 0
      ? "It has no exception flags."
      : `It is flagged: ${invoice.flags.map((flag) => `${flag.label} — ${flag.detail}`).join(" ")}`;
  const noteText = note.trim() ? ` My note so far: "${note.trim()}".` : "";
  return `Look at ${invoice.kind} ${invoice.invoiceNumber} from ${invoice.vendor} for review. ${flags} GL category is ${glCategory}.${noteText} Should I approve it, and is that GL category right?`;
}
