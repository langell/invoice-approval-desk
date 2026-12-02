import type { App, McpUiHostContext } from "@modelcontextprotocol/ext-apps";
import { useApp, useHostStyles } from "@modelcontextprotocol/ext-apps/react";
import type { CallToolResult } from "@modelcontextprotocol/client";
import { useCallback, useEffect, useState } from "react";
import { modelContext } from "../domain/present.js";
import type { DeskSummary, Invoice, QueueFilter } from "../domain/types.js";
import { ApprovalDesk } from "./ApprovalDesk.js";
import { askText } from "./PreviewDesk.js";
import { payloadOf, pillFromFilter, textOf } from "./parse.js";

const EMPTY_SUMMARY: DeskSummary = {
  pendingCount: 0,
  pendingTotalCents: 0,
  exceptionCount: 0,
  approvedCount: 0,
  rejectedCount: 0,
  flaggedCount: 0,
  totalCount: 0,
};

export function ConnectedDesk() {
  const [hostContext, setHostContext] = useState<McpUiHostContext | undefined>();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [summary, setSummary] = useState<DeskSummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [initialFilter, setInitialFilter] = useState<QueueFilter>("all");
  const [displayMode, setDisplayMode] = useState<string | undefined>();

  const apply = useCallback((result: CallToolResult) => {
    if (result.isError) {
      setError(textOf(result) || "The desk could not complete that request.");
      return;
    }
    const payload = payloadOf(result);
    if (!payload) return;
    if (payload.invoices) setInvoices(payload.invoices);
    else if (payload.invoice) {
      setInvoices((current) =>
        current.map((item) => (item.id === payload.invoice?.id ? payload.invoice! : item)),
      );
    }
    if (payload.summary) setSummary(payload.summary);
    const pill = pillFromFilter(payload.initialFilter);
    if (pill) setInitialFilter(pill);
    setError(null);
  }, []);

  const { app, error: connectError } = useApp({
    appInfo: { name: "Invoice Approval Desk", version: "1.0.0" },
    capabilities: {},
    onAppCreated: (instance) => {
      instance.ontoolresult = (result) => {
        apply(result);
        setLoading(false);
      };
      instance.ontoolinput = (input) => {
        const args = input.arguments ?? {};
        const pill = pillFromFilter({
          status: typeof args.status === "string" ? args.status : undefined,
          attentionOnly: args.attentionOnly === true,
        });
        if (pill) setInitialFilter(pill);
      };
      instance.onhostcontextchanged = (context) => {
        setHostContext((previous) => ({ ...previous, ...context }));
        if (context.displayMode) setDisplayMode(context.displayMode);
      };
      instance.onerror = (eventError) => {
        console.error(eventError);
      };
      instance.onteardown = async () => ({});
    },
  });

  useHostStyles(app, app?.getHostContext() ?? hostContext);

  const refresh = useCallback(
    async (instance: App) => {
      setLoading(true);
      try {
        const result = await instance.callServerTool({
          name: "list_invoices",
          arguments: {},
        });
        apply(result);
        const payload = payloadOf(result);
        if (payload?.summary) {
          await publish(instance, payload.summary, payload.invoices?.[0] ?? null);
        }
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Could not load the queue.");
      } finally {
        setLoading(false);
      }
    },
    [apply],
  );

  useEffect(() => {
    if (!app) return;
    setHostContext(app.getHostContext());
    if (app.getHostContext()?.displayMode) {
      setDisplayMode(app.getHostContext()?.displayMode);
    }
    void refresh(app);
  }, [app, refresh]);

  const insets = hostContext?.safeAreaInsets;

  if (connectError) {
    return (
      <main className="desk">
        <div className="banner error" role="alert">
          <p>The approval desk could not connect to the host. {connectError.message}</p>
        </div>
      </main>
    );
  }

  if (!app) {
    return (
      <main className="desk">
        <p className="loading" role="status">
          Connecting to the host…
        </p>
      </main>
    );
  }

  return (
    <div
      style={{
        paddingTop: insets?.top,
        paddingRight: insets?.right,
        paddingBottom: insets?.bottom,
        paddingLeft: insets?.left,
      }}
    >
      <ApprovalDesk
        mode="live"
        invoices={invoices}
        summary={summary}
        loading={loading && invoices.length === 0}
        busy={busy}
        error={error}
        status={status}
        initialFilter={initialFilter}
        displayMode={displayMode}
        canExpand={Boolean(hostContext?.availableDisplayModes?.includes("fullscreen"))}
        onDecide={async ({ id, decision, note, glCategory }) => {
          setBusy(true);
          try {
            const result = await app.callServerTool({
              name: "decide_invoice",
              arguments: { id, decision, note, glCategory },
            });
            apply(result);
            if (result.isError) return;
            const payload = payloadOf(result);
            const message = textOf(result);
            setStatus(message);
            if (payload?.summary && payload.invoice) {
              await publish(app, payload.summary, payload.invoice, message);
            }
          } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Could not save that decision.");
          } finally {
            setBusy(false);
          }
        }}
        onReset={async () => {
          setBusy(true);
          try {
            const result = await app.callServerTool({
              name: "reset_demo_data",
              arguments: {},
            });
            apply(result);
            const message = result.isError ? textOf(result) : "Demo queue restored.";
            setStatus(message);
            const payload = payloadOf(result);
            if (payload?.summary) {
              await publish(app, payload.summary, null, message);
            }
          } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Could not reset the demo.");
          } finally {
            setBusy(false);
          }
        }}
        onAsk={async (invoice, glCategory, note) => {
          const question = askText(invoice, glCategory, note);
          setBusy(true);
          try {
            await app.updateModelContext({
              content: [
                {
                  type: "text",
                  text: modelContext({ summary, selected: invoice }),
                },
              ],
            });
            const result = await app.sendMessage({
              role: "user",
              content: [{ type: "text", text: question }],
            });
            setStatus(
              result.isError
                ? "The host did not accept the question."
                : "Sent your question to the conversation.",
            );
          } catch (caught) {
            setStatus(
              caught instanceof Error
                ? `Could not ask the host: ${caught.message}`
                : "Could not ask the host.",
            );
          } finally {
            setBusy(false);
          }
        }}
        onRetry={async () => {
          await refresh(app);
        }}
        onToggleExpand={async () => {
          const next = displayMode === "fullscreen" ? "inline" : "fullscreen";
          try {
            const result = await app.requestDisplayMode({ mode: next });
            setDisplayMode(result.mode);
          } catch (caught) {
            setStatus(caught instanceof Error ? caught.message : "Could not change the display mode.");
          }
        }}
      />
    </div>
  );
}

async function publish(
  app: App,
  summary: DeskSummary,
  selected: Invoice | null,
  lastAction?: string,
): Promise<void> {
  const text = modelContext({ summary, selected, lastAction });
  try {
    await app.updateModelContext({ content: [{ type: "text", text }] });
  } catch {
    // The desk still works if this host does not accept context updates.
  }
  try {
    await app.sendLog({ level: "info", data: lastAction ?? text });
  } catch {
    // Logging is optional.
  }
}
