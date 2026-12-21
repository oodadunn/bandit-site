/**
 * Transactional email helper.
 *
 * Sends through Resend when RESEND_API_KEY is present. Otherwise logs a
 * structured payload so local/dev and preview deploys never crash.
 */

export type EmailAttachment = {
  filename: string;
  content: string;
};

export type EmailPayload = {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  tags?: string[];
  from?: string;
  replyTo?: string;
  attachments?: EmailAttachment[];
};

export type EmailResult = {
  ok: boolean;
  transport: "resend" | "log";
  id?: string;
  error?: string;
};

function fromAddress(): string {
  return process.env.ORDER_FROM_EMAIL?.trim() || "Bandit Wire <orders@banditwire.com>";
}

export function pricingFromAddress(): string {
  return process.env.PRICING_FROM_EMAIL?.trim() || "Bandit Wire Pricing <pricing@banditwire.com>";
}

export function orderNotifyEmail(): string {
  return process.env.ORDER_NOTIFY_EMAIL?.trim() || "jason@oodaloli.com";
}

export async function sendEmail(payload: EmailPayload): Promise<EmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const to = Array.isArray(payload.to) ? payload.to : [payload.to];

  if (!apiKey) {
    console.info(
      JSON.stringify({
        type: "email_log",
        transport: "log",
        to,
        subject: payload.subject,
        tags: payload.tags ?? [],
        from: payload.from?.trim() || fromAddress(),
        replyTo: payload.replyTo ?? null,
        attachments: payload.attachments?.map((file) => file.filename) ?? [],
        text: payload.text,
      })
    );
    return { ok: true, transport: "log" };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: payload.from?.trim() || fromAddress(),
        to,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
        tags: payload.tags?.map((name) => ({ name, value: "bandit-wire" })),
        ...(payload.replyTo ? { reply_to: payload.replyTo } : {}),
        ...(payload.attachments?.length ? { attachments: payload.attachments } : {}),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) {
      console.error("resend send failed", data);
      return { ok: false, transport: "resend", error: data.message || `Resend HTTP ${res.status}` };
    }
    return { ok: true, transport: "resend", id: data.id };
  } catch (error) {
    console.error("resend send error", error);
    return { ok: false, transport: "resend", error: error instanceof Error ? error.message : "send failed" };
  }
}

export function wrapEmailHtml(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html>
  <body style="font-family:Inter,Arial,sans-serif;background:#0A0A0A;color:#111;padding:24px;">
    <div style="max-width:640px;margin:0 auto;background:#fff;border-radius:12px;padding:24px;">
      <p style="font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#16A34A;margin:0 0 8px;">Bandit Wire</p>
      <h1 style="font-size:22px;margin:0 0 16px;">${title}</h1>
      ${bodyHtml}
    </div>
  </body>
</html>`;
}
