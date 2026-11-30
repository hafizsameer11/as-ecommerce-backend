import { env } from "@/config/env";
import { logger } from "@/core/utils/logger";

export type WhatsAppMessage = {
  /** E.164 or local NG digits; normalized before send */
  to: string;
  /** Plain text (session reply) and/or fallback body for a generic utility template */
  body: string;
  /** Our MessageTemplate code (e.g. pos.receipt) — mapped to a WATI/Meta template when configured */
  templateCode?: string;
  /** Template variables ({{name}} → custom_params) */
  vars?: Record<string, string | number | undefined | null>;
};

export interface WhatsAppProvider {
  send(msg: WhatsAppMessage): Promise<{ providerMessageId?: string }>;
}

/** Digits only, with Nigeria default when a local 0… / 10–11 digit number is given. */
export function normalizeWhatsAppPhone(raw: string): string {
  let d = raw.replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0") && d.length >= 10) d = `234${d.slice(1)}`;
  if (d.length === 10 && /^[789]/.test(d)) d = `234${d}`;
  return d;
}

function varsToParams(vars: WhatsAppMessage["vars"]): { name: string; value: string }[] {
  if (!vars) return [];
  return Object.entries(vars)
    .filter(([, v]) => v != null && String(v).length > 0)
    .map(([name, value]) => ({ name, value: String(value) }));
}

class MockWhatsAppProvider implements WhatsAppProvider {
  outbox: WhatsAppMessage[] = [];
  async send(msg: WhatsAppMessage) {
    this.outbox.push(msg);
    logger.info({ to: msg.to, templateCode: msg.templateCode, body: msg.body.slice(0, 160) }, "whatsapp (mock)");
    return { providerMessageId: `mock-wa-${Date.now()}` };
  }
}

/**
 * WATI (wati.io) WhatsApp Business API.
 *
 * Env:
 *   WATI_API_ENDPOINT — e.g. https://live-mt-server.wati.io/123456  (from WATI dashboard)
 *   WATI_API_TOKEN    — Bearer token
 *   WATI_TEMPLATE_MAP — optional JSON map of our codes → WATI template names
 *                       {"pos.receipt":"asl_receipt","pickup.ready":"asl_pickup_ready"}
 *   WATI_DEFAULT_TEMPLATE / WATI_DEFAULT_TEMPLATE_PARAM — fallback Meta template for session-less sends
 *
 * Send strategy:
 *   1. Mapped / default Meta template when we have one (business-initiated)
 *   2. Else session text (works inside the 24h customer-service window)
 */
class WatiWhatsAppProvider implements WhatsAppProvider {
  private endpoint = env.WATI_API_ENDPOINT!.replace(/\/+$/, "");
  private token = env.WATI_API_TOKEN!;
  private templateMap: Record<string, string> = (() => {
    try {
      return env.WATI_TEMPLATE_MAP ? (JSON.parse(env.WATI_TEMPLATE_MAP) as Record<string, string>) : {};
    } catch {
      logger.warn("WATI_TEMPLATE_MAP is not valid JSON — ignoring");
      return {};
    }
  })();

  private headers() {
    return {
      Authorization: `Bearer ${this.token}`,
      "Content-Type": "application/json",
    };
  }

  private async post(path: string, body: unknown): Promise<Record<string, unknown>> {
    const url = path.startsWith("http") ? path : `${this.endpoint}${path.startsWith("/") ? "" : "/"}${path}`;
    const res = await fetch(url, { method: "POST", headers: this.headers(), body: JSON.stringify(body) });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      json = { raw: text };
    }
    if (!res.ok) {
      const msg = typeof json.message === "string" ? json.message : typeof json.error === "string" ? json.error : text.slice(0, 300);
      throw new Error(`WATI ${res.status}: ${msg || res.statusText}`);
    }
    if (json.success === false) {
      throw new Error(`WATI rejected: ${typeof json.error === "string" ? json.error : JSON.stringify(json)}`);
    }
    return json;
  }

  private watiTemplateName(code?: string): string | null {
    if (code && this.templateMap[code]) return this.templateMap[code]!;
    if (env.WATI_DEFAULT_TEMPLATE) return env.WATI_DEFAULT_TEMPLATE;
    return null;
  }

  private async sendTemplate(phone: string, templateName: string, msg: WhatsAppMessage) {
    const params = varsToParams(msg.vars);
    const bodyParam = env.WATI_DEFAULT_TEMPLATE_PARAM || "body";
    if (msg.body && !params.some((p) => p.name === bodyParam)) {
      params.push({ name: bodyParam, value: msg.body });
    }
    const broadcast = `${msg.templateCode || templateName}-${Date.now()}`;

    // Prefer v3 batch endpoint; fall back to legacy v1 query-string form used by many WATI tenants.
    try {
      const json = await this.post("/api/ext/v3/messageTemplates/send", {
        template_name: templateName,
        broadcast_name: broadcast,
        recipients: [{ target: phone, phone_number: phone, custom_params: params }],
      });
      const id =
        (json.broadcast_id as string | undefined) ||
        ((json.result as { broadcast_id?: string } | undefined)?.broadcast_id);
      return { providerMessageId: id };
    } catch (v3err) {
      logger.warn({ err: v3err }, "WATI v3 template send failed — trying legacy v1");
      const json = await this.post(`/api/v1/sendTemplateMessage?whatsappNumber=${encodeURIComponent(phone)}`, {
        template_name: templateName,
        broadcast_name: broadcast,
        parameters: params.map((p) => ({ name: p.name, value: p.value })),
      });
      return {
        providerMessageId:
          (json.messageId as string | undefined) ||
          (json.id as string | undefined) ||
          undefined,
      };
    }
  }

  private async sendSessionText(phone: string, text: string) {
    try {
      const json = await this.post("/api/ext/v3/conversations/messages/text", { target: phone, text });
      const message = json.message as { id?: string } | undefined;
      return { providerMessageId: message?.id };
    } catch (v3err) {
      logger.warn({ err: v3err }, "WATI v3 session text failed — trying legacy v1");
      const json = await this.post(`/api/v1/sendSessionMessage/${encodeURIComponent(phone)}`, {
        messageText: text,
      });
      return {
        providerMessageId:
          (json.messageId as string | undefined) ||
          (json.id as string | undefined) ||
          undefined,
      };
    }
  }

  async send(msg: WhatsAppMessage) {
    const phone = normalizeWhatsAppPhone(msg.to);
    if (!phone) throw new Error("Invalid WhatsApp phone number");
    if (!msg.body?.trim() && !msg.templateCode) throw new Error("WhatsApp message has no body");

    const templateName = this.watiTemplateName(msg.templateCode);
    // Business-initiated / mapped templates first (required outside the 24h window).
    if (templateName && (msg.templateCode || env.WATI_DEFAULT_TEMPLATE)) {
      try {
        return await this.sendTemplate(phone, templateName, msg);
      } catch (err) {
        logger.warn({ err, phone, templateName }, "WATI template send failed — falling back to session text");
      }
    }

    if (!msg.body?.trim()) throw new Error("WhatsApp message has no body for session send");
    return this.sendSessionText(phone, msg.body.trim());
  }
}

function createProvider(): WhatsAppProvider & { outbox?: WhatsAppMessage[] } {
  if (env.WHATSAPP_PROVIDER === "wati") {
    if (!env.WATI_API_ENDPOINT || !env.WATI_API_TOKEN) {
      logger.error("WHATSAPP_PROVIDER=wati but WATI_API_ENDPOINT / WATI_API_TOKEN missing — using mock");
      return new MockWhatsAppProvider();
    }
    return new WatiWhatsAppProvider();
  }
  return new MockWhatsAppProvider();
}

export const whatsapp = createProvider();
