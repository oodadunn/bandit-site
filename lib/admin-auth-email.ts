import { getSiteBaseUrl } from "@/lib/stripe";
import { escapeHtml, sendEmail, wrapEmailHtml, type EmailPayload, type EmailResult } from "@/lib/email";

export const BANDIT_ADMIN_FROM = "Bandit Wire Admin <orders@banditwire.com>";

type SendEmailFn = (payload: EmailPayload) => Promise<EmailResult>;
let sendEmailImpl: SendEmailFn = sendEmail;

export function setAdminAuthSendEmailForTests(fn: SendEmailFn | null): void {
  sendEmailImpl = fn ?? sendEmail;
}

export async function sendAdminAuthEmail(input: {
  to: string;
  purpose: "magic_link" | "password_2fa";
  code: string;
  magicToken: string | null;
}): Promise<EmailResult> {
  const base = getSiteBaseUrl();
  const magicUrl = input.magicToken
    ? `${base}/api/admin/login/callback?token=${encodeURIComponent(input.magicToken)}`
    : null;
  const title = input.purpose === "magic_link" ? "Your Bandit Wire Admin sign-in link" : "Your Bandit Wire Admin verification code";
  const intro =
    input.purpose === "magic_link"
      ? "Use the button below or enter the 6-digit code to open the admin portal. The link and code expire in 10 minutes and can be used once."
      : "Enter this 6-digit code to finish signing in. It expires in 10 minutes and can be used once.";

  const html = wrapEmailHtml(
    title,
    `<p style="margin:0 0 16px;">${escapeHtml(intro)}</p>
     <p style="margin:0 0 8px;font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:#15803D;font-weight:700;">Verification code</p>
     <p style="margin:0 0 16px;font-size:32px;letter-spacing:.28em;font-weight:800;color:#111827;">${escapeHtml(input.code)}</p>
     ${
       magicUrl
         ? `<p style="margin:0 0 8px;"><a href="${escapeHtml(magicUrl)}" style="display:inline-block;background:#16A34A;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:700;">Open Bandit Wire Admin</a></p>
            <p style="margin:12px 0 0;color:#6B7280;font-size:12px;word-break:break-all;">${escapeHtml(magicUrl)}</p>`
         : ""
     }
     <p style="margin:16px 0 0;color:#6B7280;font-size:12px;">If you did not request this, you can ignore this email.</p>`
  );

  const text = [
    title,
    intro,
    `Verification code: ${input.code}`,
    magicUrl ? `Sign-in link: ${magicUrl}` : null,
    "This code expires in 10 minutes and can be used once.",
  ]
    .filter(Boolean)
    .join("\n");

  return sendEmailImpl({
    to: input.to,
    from: BANDIT_ADMIN_FROM,
    subject: input.purpose === "magic_link" ? "Bandit Wire Admin sign-in" : "Bandit Wire Admin verification code",
    html,
    text,
    tags: ["admin-auth"],
  });
}
