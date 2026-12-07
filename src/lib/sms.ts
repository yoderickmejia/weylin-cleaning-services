/**
 * Sends an SMS via the Quo / OpenPhone API when QUO_API_KEY and QUO_NUMBER are
 * configured. Otherwise falls back to "log mode": the message is logged to the
 * server console so nothing is lost while the integration is set up.
 *
 * Env vars (see .env.example):
 *   QUO_API_KEY — OpenPhone API key (sent as the Authorization header, no "Bearer")
 *   QUO_NUMBER  — your Quo / OpenPhone number in E.164 format, e.g. "+18623552863"
 */
export async function sendLeadSms({ to, content }: { to: string; content: string }) {
  const apiKey = process.env.QUO_API_KEY;
  const from = process.env.QUO_NUMBER;

  const normalized = toE164(to);
  if (!normalized) {
    console.warn(`[sms:skip] Could not normalize phone to E.164: "${to}"`);
    return { ok: false as const, error: "invalid_phone" };
  }

  if (!apiKey || !from) {
    console.info(
      "\n[sms:log-mode] No QUO_API_KEY/QUO_NUMBER set — logging SMS instead of sending.\n" +
        `  → To: ${normalized}\n  → ${content}\n`,
    );
    return { ok: true as const, mode: "log" as const };
  }

  try {
    const res = await fetch("https://api.openphone.com/v1/messages", {
      method: "POST",
      headers: {
        Authorization: apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ from, to: [normalized], content }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error(`[sms:http-error] ${res.status} ${res.statusText} ${detail}`);
      return { ok: false as const, mode: "quo" as const, error: "send_failed" };
    }

    return { ok: true as const, mode: "quo" as const };
  } catch (err) {
    console.error("[sms:exception]", err);
    return { ok: false as const, mode: "quo" as const, error: "send_failed" };
  }
}

/**
 * Normalizes a user-entered US phone number to E.164 (+1XXXXXXXXXX).
 * Returns null when it can't produce a plausible number.
 */
export function toE164(raw: string): string | null {
  const trimmed = raw.trim();
  const hadPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");

  if (hadPlus) {
    // Already international — keep as-is if it looks valid.
    return digits.length >= 11 && digits.length <= 15 ? `+${digits}` : null;
  }
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

/** First-contact confirmation copy sent to a new lead, summarizing their request. */
export function leadSmsMessage(d: {
  firstName: string;
  cleaningType: string;
  bedrooms: string;
  bathrooms: string;
  squareFeet?: string;
}) {
  const name = d.firstName.trim();
  const details = [
    d.cleaningType,
    d.bedrooms === "Studio" ? "Studio" : d.bedrooms ? `${d.bedrooms} Bedrooms` : "",
    d.bathrooms ? `${d.bathrooms} Bathrooms` : "",
    d.squareFeet ? `${d.squareFeet} Sq Ft` : "",
  ]
    .filter(Boolean)
    .join(" | ");

  return [
    `👋 Hello${name ? ` ${name}` : ""},`,
    ``,
    `This is Luis from Weylin Cleaning Services LLC`,
    ``,
    `Thank you for contacting us!`,
    `We received your request for a ${details}.`,
    ``,
    `Reply to this message, and we'll send you your personalized quote along with everything included in your cleaning.`,
    ``,
    `⭐ Our team is already reviewing your request and typically responds within 5–10 minutes during business hours.`,
  ].join("\n");
}
