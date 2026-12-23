/**
 * Combined Sales Order acceptance: e-sign, optional account setup, payment sync.
 * Never auto-issues a vendor PO.
 */
import {
  getOpsOrderByToken,
  signSalesOrder,
  toCustomerSalesOrderView,
  type CustomerSalesOrderView,
  type WireOpsOrder,
} from "@/lib/order-to-cash";
import { ensureCustomerAccountForOrder, findCustomerAccountByEmail, sendAccountMagicLink } from "@/lib/account-auth";
import { syncSalesOrderPaymentIntent } from "@/lib/sales-order-stripe";
import { getStripePublishableKey, isStripeConfigured } from "@/lib/stripe";

export type SalesOrderCheckoutContext = {
  salesOrder: CustomerSalesOrderView;
  accountExists: boolean;
  stripePublishableKey: string | null;
  embeddedPaymentAvailable: boolean;
};

export async function salesOrderCheckoutContext(token: string): Promise<SalesOrderCheckoutContext | null> {
  const order = await getOpsOrderByToken(token);
  if (!order || !order.sales_order_number) return null;
  const account = order.email ? await findCustomerAccountByEmail(order.email) : null;
  const publishable = getStripePublishableKey();
  return {
    salesOrder: toCustomerSalesOrderView(order),
    accountExists: Boolean(account),
    stripePublishableKey: publishable,
    embeddedPaymentAvailable: Boolean(publishable && isStripeConfigured()),
  };
}

export async function acceptSalesOrderCheckout(
  token: string,
  input: {
    name: string;
    title?: string | null;
    agreed: boolean;
    ip?: string | null;
    createAccount?: boolean;
    paymentIntentId?: string | null;
  }
): Promise<{
  order: WireOpsOrder;
  salesOrder: CustomerSalesOrderView;
  accountCreated: boolean;
  accountReady: boolean;
  magicLinkSent: boolean;
}> {
  const before = await getOpsOrderByToken(token);
  if (!before) throw new Error("Sales Order not found.");
  const alreadySigned = Boolean(before.sales_order_signed_at);

  let order = await signSalesOrder(token, {
    name: input.name,
    title: input.title,
    agreed: input.agreed,
    ip: input.ip,
    notify: false,
  });

  let accountCreated = false;
  let accountReady = Boolean(order.customer_id);
  let magicLinkSent = false;
  if (input.createAccount && order.email) {
    const ensured = await ensureCustomerAccountForOrder({
      email: order.email,
      name: input.name || order.customer_name,
      company: order.company,
      orderId: order.id,
    });
    accountCreated = ensured.created;
    accountReady = Boolean(ensured.userId);
    if (ensured.userId) {
      const refreshed = await getOpsOrderByToken(token);
      if (refreshed) order = refreshed;
      if (order.email) {
        const sent = await sendAccountMagicLink({
          email: order.email,
          name: input.name || order.customer_name,
          company: order.company,
        });
        magicLinkSent = sent.ok;
      }
    }
  }

  if (input.paymentIntentId) {
    const synced = await syncSalesOrderPaymentIntent(input.paymentIntentId);
    if (synced) order = synced;
  }

  if (!alreadySigned) {
    try {
      const { sendSalesOrderSignedEmails } = await import("@/lib/order-to-cash-emails");
      await sendSalesOrderSignedEmails(order);
    } catch (error) {
      console.error("sales order signed emails failed", error);
    }
  }

  return {
    order,
    salesOrder: toCustomerSalesOrderView(order),
    accountCreated,
    accountReady,
    magicLinkSent,
  };
}
