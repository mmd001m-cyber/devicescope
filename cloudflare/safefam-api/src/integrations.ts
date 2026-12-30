export interface MessagingEnv {
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_ADMIN_CHAT_ID?: string;
  BALE_BOT_TOKEN?: string;
  BALE_ADMIN_CHAT_ID?: string;
  RUBIKA_BOT_TOKEN?: string;
  RUBIKA_ADMIN_CHAT_ID?: string;
  WHATSAPP_ACCESS_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_ADMIN_PHONE?: string;
  INSTAGRAM_ACCESS_TOKEN?: string;
  INSTAGRAM_BUSINESS_ACCOUNT_ID?: string;
  INSTAGRAM_ADMIN_IGSID?: string;
  META_GRAPH_API_VERSION?: string;
}

export type DeliveryStatus = Record<string, "sent" | "not_configured" | "failed">;

async function postJson(url: string, body: unknown, headers: HeadersInit = {}): Promise<boolean> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...Object.fromEntries(new Headers(headers).entries()) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) return false;
    const data = await response.json() as Record<string, unknown>;
    if (typeof data.ok === "boolean") return data.ok;
    if (typeof data.status === "string") return data.status === "OK";
    return true;
  } catch {
    return false;
  }
}

/**
 * Send only a user-submitted support notification to explicitly configured admin chats.
 * This module never polls or imports private account messages from any platform.
 */
export async function notifySupportChannels(env: MessagingEnv, message: string): Promise<DeliveryStatus> {
  const result: DeliveryStatus = {};
  const graphVersion = env.META_GRAPH_API_VERSION || "v27.0";
  const tasks: Array<[string, boolean, Promise<boolean> | null]> = [
    ["telegram", !!(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_ADMIN_CHAT_ID),
      env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_ADMIN_CHAT_ID
        ? postJson(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { chat_id: env.TELEGRAM_ADMIN_CHAT_ID, text: message })
        : null],
    ["bale", !!(env.BALE_BOT_TOKEN && env.BALE_ADMIN_CHAT_ID),
      env.BALE_BOT_TOKEN && env.BALE_ADMIN_CHAT_ID
        ? postJson(`https://tapi.bale.ai/bot${env.BALE_BOT_TOKEN}/sendMessage`, { chat_id: env.BALE_ADMIN_CHAT_ID, text: message })
        : null],
    ["rubika", !!(env.RUBIKA_BOT_TOKEN && env.RUBIKA_ADMIN_CHAT_ID),
      env.RUBIKA_BOT_TOKEN && env.RUBIKA_ADMIN_CHAT_ID
        ? postJson(`https://botapi.rubika.ir/v3/${env.RUBIKA_BOT_TOKEN}/sendMessage`, { chat_id: env.RUBIKA_ADMIN_CHAT_ID, text: message })
        : null],
    ["whatsapp", !!(env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID && env.WHATSAPP_ADMIN_PHONE),
      env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID && env.WHATSAPP_ADMIN_PHONE
        ? postJson(`https://graph.facebook.com/${graphVersion}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
            messaging_product: "whatsapp", to: env.WHATSAPP_ADMIN_PHONE, type: "text", text: { body: message }
          }, { authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}` })
        : null],
    ["instagram", !!(env.INSTAGRAM_ACCESS_TOKEN && env.INSTAGRAM_BUSINESS_ACCOUNT_ID && env.INSTAGRAM_ADMIN_IGSID),
      env.INSTAGRAM_ACCESS_TOKEN && env.INSTAGRAM_BUSINESS_ACCOUNT_ID && env.INSTAGRAM_ADMIN_IGSID
        ? postJson(`https://graph.facebook.com/${graphVersion}/${env.INSTAGRAM_BUSINESS_ACCOUNT_ID}/messages`, {
            recipient: { id: env.INSTAGRAM_ADMIN_IGSID }, message: { text: message }
          }, { authorization: `Bearer ${env.INSTAGRAM_ACCESS_TOKEN}` })
        : null]
  ];
  await Promise.all(tasks.map(async ([name, configured, task]) => {
    result[name] = !configured ? "not_configured" : await task! ? "sent" : "failed";
  }));
  return result;
}
