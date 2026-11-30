/**
 * Concierge notifications: customer e-mail + WhatsApp (when phone is on the request) + push for app users,
 * staff in-app notifications. WhatsApp matches the prototype (concierge updates prefer WA).
 */
import { env } from "@/config/env";
import { prisma } from "@/core/db/prisma";
import { events } from "@/core/events/bus";
import { formatNaira } from "@/core/utils/money";
import { messaging } from "@/modules/marketing/messaging/messaging.service";
import { STATUS_LABELS } from "@/modules/platform/settings/status-labels";
import { preferred } from "@/modules/support/notifications/notifications.service";
import { notifyStaff } from "../concierge.common";

/** statuses the customer hears about (sourcing / quoted have their own messages) */
const ANNOUNCE = new Set(["approved", "ordered", "in_transit", "delivered", "cancelled", "unavailable"]);

async function context(requestId: string) {
  const r = await prisma.conciergeRequest.findUnique({
    where: { id: requestId },
    include: { customer: { select: { firstName: true, phone: true } } },
  });
  if (!r) return null;
  const vars = {
    firstName: r.customer?.firstName || r.contactName.split(" ")[0] || "there",
    requestNumber: r.number,
    itemName: [r.brand, r.itemName].filter(Boolean).join(" "),
    status: STATUS_LABELS.concierge.customer[r.status],
    requestUrl: r.customerId ? `${env.WEB_URL}/account/requests?id=${r.number}` : `${env.WEB_URL}/track-request?id=${r.number}`,
  };
  const phone = r.contactPhone || r.customer?.phone || null;
  return { r, vars, phone };
}

async function notifyWhatsApp(phone: string | null | undefined, code: string, vars: Record<string, string | number | undefined | null>) {
  if (!phone) return;
  await messaging.whatsapp(phone, code, vars);
}

export function registerConciergeListeners() {
  events.on("concierge.requested", async ({ requestId }) => {
    const c = await context(requestId);
    if (!c) return;
    await messaging.email(c.r.contactEmail, "concierge.received", c.vars);
    await notifyWhatsApp(c.phone, "concierge.received", c.vars);
    await notifyStaff("concierge_request", {
      title: `New concierge request · ${c.r.number}`,
      body: `${c.r.contactName}: ${c.vars.itemName} (${c.r.category}, ${c.r.priority}).`,
      link: `/concierge/inbox?id=${c.r.id}`,
    });
  });

  events.on("concierge.quoted", async ({ quoteId }) => {
    const q = await prisma.conciergeQuote.findUnique({ where: { id: quoteId } });
    const c = q && (await context(q.requestId));
    if (!q || !c) return;
    const vars = { ...c.vars, quoteNumber: q.number, total: formatNaira(q.total), deposit: formatNaira(q.deposit), expiresAt: q.expiresAt.toUTCString() };
    await messaging.email(c.r.contactEmail, "concierge.quoted", vars);
    await notifyWhatsApp(c.phone, "concierge.quoted", vars);
    await preferred.push(c.r.customerId, "concierge", "concierge.quoted", vars, { requestId: c.r.id });
  });

  events.on("concierge.status_changed", async ({ requestId, to }) => {
    if (!ANNOUNCE.has(to)) return;
    const c = await context(requestId);
    if (!c) return;
    await messaging.email(c.r.contactEmail, "concierge.status", c.vars);
    await notifyWhatsApp(c.phone, "concierge.status", c.vars);
    await preferred.push(c.r.customerId, "concierge", "concierge.status", c.vars, { requestId: c.r.id });
  });
}
