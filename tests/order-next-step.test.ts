import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  customerQuoteWasSent,
  defaultTabForOpsStatus,
  orderNextStep,
  salesOrderEsignCopy,
} from "../lib/order-next-step";

describe("order next step", () => {
  it("points each Order-to-Cash stage at the right workspace tab", () => {
    assert.equal(orderNextStep("quote_requested").tab, "rfqs");
    assert.match(orderNextStep("quote_requested").message, /Send freight RFQs/);
    assert.equal(orderNextStep("vendor_freight_requested").tab, "rfqs");
    assert.equal(orderNextStep("vendor_quoted").tab, "customer");
    assert.match(orderNextStep("vendor_quoted").message, /email Quote & Sales Order/);
    assert.equal(orderNextStep("customer_quoted").tab, "customer");
    assert.match(orderNextStep("customer_quoted").message, /acceptance and payment/);
    assert.equal(orderNextStep("sales_order_signed").tab, "billing");
    assert.equal(orderNextStep("paid").tab, "billing");
    assert.match(orderNextStep("paid").message, /Create Vendor PO/);
    assert.equal(orderNextStep("paid", { vendor_purchase_order_id: "po-1" }).tab, "shipping");
    assert.equal(orderNextStep("in_transit").tab, "shipping");
    assert.equal(orderNextStep("delivered").tab, "billing");
  });

  it("lands vendor-quoted orders on the customer quote tab", () => {
    assert.equal(defaultTabForOpsStatus("vendor_quoted"), "customer");
    assert.equal(defaultTabForOpsStatus("quote_requested"), "rfqs");
    assert.equal(defaultTabForOpsStatus("sales_order_signed"), "customer");
  });

  it("does not claim the Sales Order is waiting for signature before it is sent", () => {
    assert.equal(
      salesOrderEsignCopy({ ops_status: "vendor_quoted", sales_order_signed_at: null }),
      "Sales Order: Not sent yet — click Email Quote & Sales Order Link to Customer below."
    );
    assert.equal(
      salesOrderEsignCopy({ ops_status: "customer_quoted", sales_order_signed_at: null }),
      "Waiting for customer signature"
    );
    assert.equal(customerQuoteWasSent({ ops_status: "vendor_quoted" }), false);
    assert.equal(customerQuoteWasSent({ ops_status: "customer_quoted" }), true);
  });
});
