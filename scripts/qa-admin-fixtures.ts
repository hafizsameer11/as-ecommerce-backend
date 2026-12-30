/**
 * Local-only fixtures so Admin QA blocked cases have records to open.
 * Safe to re-run: existing QA numbers are left in place.
 */
import { prisma } from "../src/core/db/prisma";

const CUSTOMER_EMAIL = "john.doe@example.com";

async function ensureOrder(opts: {
  number: string;
  status: "delivered" | "shipped" | "processing" | "paid";
  productId: string;
  productName: string;
  brand: string;
  unitPrice: number;
  customerId: string;
  email: string;
}) {
  const existing = await prisma.order.findUnique({ where: { number: opts.number }, include: { items: true } });
  if (existing) return existing;
  const now = new Date();
  return prisma.order.create({
    data: {
      number: opts.number,
      customerId: opts.customerId,
      accessToken: `qa-${opts.number}`,
      status: opts.status,
      paymentStatus: "paid",
      subtotal: opts.unitPrice,
      tax: Math.round(opts.unitPrice * 0.075),
      taxIncluded: Math.round(opts.unitPrice * 0.075),
      shipping: 400000,
      total: opts.unitPrice + 400000,
      amountPaid: opts.unitPrice + 400000,
      paidAt: now,
      deliveredAt: opts.status === "delivered" ? now : null,
      contact: { email: opts.email, phone: "+234 800 000 0000", firstName: "John", lastName: "Doe" },
      shippingAddress: { fullName: "John Doe", address: "12 Admiralty Way", city: "Lagos", state: "Lagos", country: "NG" },
      items: {
        create: [{
          productId: opts.productId,
          name: opts.productName,
          brand: opts.brand,
          qty: 1,
          unitPrice: opts.unitPrice,
          lineTotal: opts.unitPrice,
          size: "M",
        }],
      },
      events: { create: [{ type: opts.status, title: "QA fixture", detail: "Seeded for admin QA" }] },
    },
    include: { items: true },
  });
}

async function ensureReturn(number: string, orderId: string, customerId: string, orderItemId: string, reason: string, refundAmount: number) {
  const existing = await prisma.returnRequest.findUnique({ where: { number } });
  if (existing) return existing;
  return prisma.returnRequest.create({
    data: {
      number,
      orderId,
      customerId,
      reason,
      details: "QA fixture return",
      status: "requested",
      refundAmount,
      items: { create: [{ orderItemId, qty: 1 }] },
      events: { create: [{ status: "requested", note: "QA fixture", actor: "qa" }] },
    },
  });
}

async function main() {
  const customer = await prisma.customer.findUniqueOrThrow({ where: { email: CUSTOMER_EMAIL } });
  const apparel = await prisma.product.findUniqueOrThrow({ where: { handle: "c1" }, include: { brand: true } });
  const fragrance = await prisma.product.findUniqueOrThrow({ where: { handle: "fr1" }, include: { brand: true } });

  const delivered = await ensureOrder({
    number: "ASL-ORD-QA-1001",
    status: "delivered",
    productId: apparel.id,
    productName: apparel.name,
    brand: apparel.brand.name,
    unitPrice: apparel.price,
    customerId: customer.id,
    email: customer.email,
  });
  const shipped = await ensureOrder({
    number: "ASL-ORD-QA-1002",
    status: "shipped",
    productId: apparel.id,
    productName: apparel.name,
    brand: apparel.brand.name,
    unitPrice: apparel.price,
    customerId: customer.id,
    email: customer.email,
  });
  const fragranceOrder = await ensureOrder({
    number: "ASL-ORD-QA-1003",
    status: "delivered",
    productId: fragrance.id,
    productName: fragrance.name,
    brand: fragrance.brand.name,
    unitPrice: fragrance.price,
    customerId: customer.id,
    email: customer.email,
  });
  await ensureOrder({
    number: "ASL-ORD-QA-1004",
    status: "delivered",
    productId: apparel.id,
    productName: apparel.name,
    brand: apparel.brand.name,
    unitPrice: apparel.price,
    customerId: customer.id,
    email: customer.email,
  });
  await ensureOrder({
    number: "ASL-ORD-QA-1005",
    status: "paid",
    productId: apparel.id,
    productName: apparel.name,
    brand: apparel.brand.name,
    unitPrice: apparel.price,
    customerId: customer.id,
    email: customer.email,
  });
  await ensureOrder({
    number: "ASL-ORD-QA-1006",
    status: "processing",
    productId: apparel.id,
    productName: apparel.name,
    brand: apparel.brand.name,
    unitPrice: apparel.price,
    customerId: customer.id,
    email: customer.email,
  });

  await ensureReturn("RMA-QA-1001", delivered.id, customer.id, delivered.items[0].id, "Size too small", apparel.price);
  await ensureReturn("RMA-QA-1002", delivered.id, customer.id, delivered.items[0].id, "Changed mind", apparel.price);
  await ensureReturn("RMA-QA-FRAG", fragranceOrder.id, customer.id, fragranceOrder.items[0].id, "Scent not as expected", fragrance.price);

  const shipment = await prisma.shipment.findUnique({ where: { number: "SHP-QA-1002" } });
  if (!shipment) {
    await prisma.shipment.create({
      data: {
        number: "SHP-QA-1002",
        orderId: shipped.id,
        carrier: "GIG",
        service: "Standard",
        trackingNumber: "GIG-QA-1002",
        status: "in_transit",
        destination: "Lagos",
        itemsCount: 1,
        declaredValue: apparel.price,
        shippedAt: new Date(),
        events: { create: [{ status: "in_transit", location: "Lagos hub", note: "QA fixture" }] },
      },
    });
  }

  const supplier = await prisma.supplier.findFirst({ where: { email: "qa.supplier@example.com" } });
  if (!supplier) {
    await prisma.supplier.create({
      data: {
        name: "QA Milano Sourcing",
        contact: "Luca Bianchi",
        email: "qa.supplier@example.com",
        phone: "+39 02 0000 0000",
        country: "Italy",
        city: "Milan",
        categories: ["Clothing", "Footwear"],
        brands: ["ASL"],
        status: "active",
        notes: "QA fixture supplier",
      },
    });
  }

  const payout = await prisma.payout.findUnique({ where: { number: "PO-QA-1001" } });
  if (!payout) {
    await prisma.payout.create({
      data: {
        number: "PO-QA-1001",
        provider: "paystack",
        reference: "PO-QA-REF-1001",
        status: "scheduled",
        gross: 25000000,
        fees: 375000,
        refunds: 1500000,
        net: 23125000,
        bankName: "Access Bank",
        bankAccountMasked: "****1234",
        bankAccountName: "ASL ORIGINALS",
        scheduledAt: new Date(),
        notes: "QA fixture payout with refunds",
      },
    });
  }

  const qaOrders = await prisma.order.findMany({
    where: { number: { in: ["ASL-ORD-QA-1001", "ASL-ORD-QA-1002", "ASL-ORD-QA-1003", "ASL-ORD-QA-1004", "ASL-ORD-QA-1005", "ASL-ORD-QA-1006"] } },
  });
  for (const order of qaOrders) {
    const reference = `PAY-QA-${order.number.slice(-4)}`;
    const existing = await prisma.payment.findUnique({ where: { reference } });
    const refunded = order.amountRefunded;
    const status = refunded <= 0 ? "succeeded" : refunded >= order.total ? "refunded" : "partially_refunded";
    if (!existing) {
      await prisma.payment.create({
        data: {
          reference,
          provider: "mock",
          purpose: "order",
          method: order.paymentMethod,
          status,
          amount: order.total,
          fee: 25000,
          amountRefunded: refunded,
          customerId: customer.id,
          email: customer.email,
          orderId: order.id,
          paidAt: order.paidAt ?? new Date(),
        },
      });
    } else if (existing.orderId !== order.id || existing.amount !== order.total || existing.amountRefunded !== refunded || existing.status !== status) {
      await prisma.payment.update({
        where: { id: existing.id },
        data: {
          orderId: order.id,
          amount: order.total,
          amountRefunded: refunded,
          status,
          fee: existing.fee || 25000,
        },
      });
    }
  }

  const wallet = await prisma.wallet.findUniqueOrThrow({ where: { customerId: customer.id } });
  let bank = await prisma.bankAccount.findFirst({ where: { customerId: customer.id, isDefault: true } })
    ?? await prisma.bankAccount.findFirst({ where: { customerId: customer.id } });
  if (!bank) {
    bank = await prisma.bankAccount.create({
      data: {
        customerId: customer.id,
        bankCode: "044",
        bankName: "Access Bank",
        accountNumber: "0123456789",
        accountName: "JOHN DOE",
        isDefault: true,
      },
    });
  }
  const pendingMeta = {
    bankAccountId: bank.id,
    bankCode: bank.bankCode,
    accountNumber: bank.accountNumber,
    accountName: bank.accountName,
  };
  const pending = await prisma.walletTransaction.findUnique({ where: { reference: "WTX-QA-PENDING" } });
  if (!pending) {
    const nextBalance = wallet.balance - 500000;
    if (nextBalance < 0) throw new Error("QA wallet balance is too low for a pending withdrawal fixture.");
    await prisma.$transaction([
      prisma.wallet.update({
        where: { id: wallet.id },
        data: { balance: nextBalance, held: { increment: 500000 } },
      }),
      prisma.walletTransaction.create({
        data: {
          reference: "WTX-QA-PENDING",
          walletId: wallet.id,
          kind: "withdrawal",
          status: "pending",
          amount: -500000,
          balanceAfter: nextBalance,
          title: "QA pending withdrawal",
          channel: "bank_transfer",
          meta: pendingMeta,
        },
      }),
    ]);
  } else if (pending.status === "pending" && pending.meta == null) {
    const nextBalance = wallet.balance - 500000;
    if (nextBalance < 0) throw new Error("QA wallet balance is too low to repair the pending withdrawal fixture.");
    await prisma.$transaction([
      prisma.wallet.update({
        where: { id: wallet.id },
        data: { balance: nextBalance, held: { increment: 500000 } },
      }),
      prisma.walletTransaction.update({
        where: { id: pending.id },
        data: { meta: pendingMeta, balanceAfter: nextBalance, subtitle: `${bank.bankName} ••••${bank.accountNumber.slice(-4)}` },
      }),
    ]);
  }

  const cat = await prisma.blogCategory.findFirst();
  const author = await prisma.blogAuthor.findFirst();
  if (cat && author) {
    const posts = [
      ["qa-house-notes", "House notes from Lagos"],
      ["qa-fit-guide", "How we fit tailoring"],
      ["qa-concierge", "Inside a concierge request"],
    ] as const;
    for (const [slug, title] of posts) {
      await prisma.blogPost.upsert({
        where: { slug },
        update: { status: "published", publishedAt: new Date() },
        create: {
          title,
          slug,
          excerpt: title,
          content: `<p>${title}</p>`,
          categoryId: cat.id,
          authorId: author.id,
          status: "published",
          publishedAt: new Date(),
        },
      });
    }
  }

  const abandoned = await prisma.cart.findFirst({ where: { email: "qa.abandoned@example.com", status: "abandoned" } });
  if (!abandoned) {
    await prisma.cart.create({
      data: {
        customerId: customer.id,
        email: "qa.abandoned@example.com",
        status: "abandoned",
        abandonedAt: new Date(),
        lastActivityAt: new Date(Date.now() - 2 * 60 * 60_000),
        items: {
          create: [{
            productId: apparel.id,
            qty: 1,
            unitPrice: apparel.price,
            size: "M",
          }],
        },
      },
    });
  }

  const ticket = await prisma.ticket.findUnique({ where: { number: "TKT-QA-1001" } });
  if (!ticket) {
    await prisma.ticket.create({
      data: {
        number: "TKT-QA-1001",
        subject: "QA support ticket",
        status: "open",
        priority: "normal",
        channel: "web",
        category: "order",
        customerId: customer.id,
        customerName: "John Doe",
        customerEmail: customer.email,
        orderRef: "ASL-ORD-QA-1001",
        messages: {
          create: [{ author: "customer", authorName: "John Doe", body: "QA fixture ticket" }],
        },
      },
    });
  }

  console.log("QA fixtures ready");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
