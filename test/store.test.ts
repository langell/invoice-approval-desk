import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { toIsoDate } from "../src/domain/money.js";
import { DeskError, DeskStore, needsAttention } from "../src/domain/store.js";

const clock = new Date(2026, 11, 1, 12, 0, 0);

function store(): DeskStore {
  return new DeskStore(() => new Date(clock.getTime()));
}

describe("sample queue", () => {
  it("seeds eight realistic invoices and expenses", () => {
    const desk = store();
    const invoices = desk.list();
    assert.equal(invoices.length, 8);
    assert.deepEqual(
      invoices.map((invoice) => invoice.id),
      [
        "inv_helios",
        "inv_meridian",
        "inv_apex",
        "exp_maya",
        "inv_northwind",
        "inv_harbor",
        "inv_greenline",
        "exp_jordan",
      ],
    );

    for (const invoice of invoices) {
      assert.equal(invoice.subtotalCents + invoice.taxCents, invoice.totalCents);
      assert.ok(invoice.lineItems.length > 0);
    }

    const summary = desk.summary();
    assert.equal(summary.pendingCount, 5);
    assert.equal(summary.approvedCount, 1);
    assert.equal(summary.rejectedCount, 1);
    assert.equal(summary.flaggedCount, 1);
    assert.equal(summary.exceptionCount, 5);
    assert.equal(summary.totalCount, 8);

    const helios = desk.get("inv_helios");
    assert.ok(helios);
    assert.equal(helios.flags[0]?.code, "po_mismatch");
    assert.ok((helios.poAuthorizedCents ?? 0) < helios.totalCents);
    assert.ok(helios.dueDate < toIsoDate(clock));

    assert.equal(desk.get("inv_meridian")?.flags[0]?.code, "over_threshold");
    assert.equal(desk.get("inv_apex")?.flags[0]?.code, "possible_duplicate");
    assert.equal(desk.get("exp_maya")?.flags[0]?.code, "missing_receipt");
    assert.equal(desk.get("exp_maya")?.receiptPresent, false);
    assert.equal(desk.get("inv_northwind")?.flags.length, 0);
    assert.equal(desk.get("inv_harbor")?.status, "flagged");
    assert.equal(desk.get("inv_greenline")?.status, "approved");
    assert.equal(desk.get("exp_jordan")?.status, "rejected");
  });

  it("filters by attention, status, vendor, and query", () => {
    const desk = store();
    assert.equal(desk.list({ attentionOnly: true }).length, 5);
    assert.ok(desk.list({ attentionOnly: true }).every(needsAttention));
    assert.equal(desk.list({ status: "pending" }).length, 5);
    assert.equal(desk.list({ status: "approved" }).length, 1);
    assert.equal(desk.list({ vendor: "helios" }).length, 1);
    assert.equal(desk.list({ query: "INV-10482" })[0]?.id, "inv_northwind");
    assert.equal(desk.list({ severity: "critical" }).length, 3);
  });
});

describe("decisions", () => {
  it("approves with a note and GL override, then reset restores the seed", () => {
    const desk = store();
    const before = desk.summary().pendingCount;
    const updated = desk.decide({
      id: "inv_northwind",
      decision: "approve",
      note: "Matches the purchase order.",
      glCategory: "Marketing",
    });

    assert.equal(updated.status, "approved");
    assert.equal(updated.glCategory, "Marketing");
    assert.equal(updated.glOverridden, true);
    assert.equal(updated.reviewerNote, "Matches the purchase order.");
    assert.ok(updated.decidedAt);
    assert.equal(desk.summary().pendingCount, before - 1);
    assert.equal(desk.get("inv_northwind")?.status, "approved");

    desk.decide({ id: "inv_helios", decision: "reject", note: "Overage not approved." });
    assert.equal(desk.get("inv_helios")?.status, "rejected");

    desk.decide({ id: "exp_maya", decision: "flag", note: "Waiting on the receipt." });
    assert.equal(desk.get("exp_maya")?.status, "flagged");

    desk.reset();
    assert.equal(desk.get("inv_northwind")?.status, "pending");
    assert.equal(desk.get("inv_northwind")?.glCategory, "Office Supplies");
    assert.equal(desk.get("inv_northwind")?.glOverridden, false);
    assert.equal(desk.get("inv_helios")?.status, "pending");
    assert.equal(desk.get("exp_maya")?.status, "pending");
    assert.equal(desk.summary().pendingCount, 5);
  });

  it("rejects unknown ids and GL categories", () => {
    const desk = store();
    assert.throws(
      () => desk.decide({ id: "missing", decision: "approve" }),
      DeskError,
    );
    assert.throws(
      () => desk.decide({ id: "inv_northwind", decision: "approve", glCategory: "Pets" }),
      /Unknown GL category/,
    );
    assert.equal(desk.get("inv_northwind")?.status, "pending");
  });
});
