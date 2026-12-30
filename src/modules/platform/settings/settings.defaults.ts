/**
 * Single source of truth for business rules that the UIs currently hard-code
 * (and disagree on). Every value is editable from admin → /settings and is served
 * to asl-web / asl-mobile via GET /store/settings/public.
 *
 * Resolved inconsistencies (see docs/DECISIONS.md):
 *  U1 delivery fees      → shipping zones + `shipping.freeShippingThreshold`
 *  U2 customer tiers     → Standard / Silver / Gold / Signature (ClubTier table)
 *  U3 return window      → `returns.windowDays`
 *  U4 concierge statuses → one enum + `labels.concierge` per screen
 *  U8 account deletion   → `account.deletionGraceDays` (self-service)
 *  U9 concierge fees     → `concierge.serviceFee`, `concierge.shippingEstimate`
 */
import { z } from "zod";

const money = z.number().int().min(0); // kobo

export const settingsSchemas = {
  profile: z.object({
    legalName: z.string(),
    displayName: z.string(),
    supportEmail: z.string().email(),
    supportPhone: z.string(),
    whatsapp: z.string(),
    address: z.string(),
    city: z.string(),
    country: z.string(),
    timezone: z.string(),
    currency: z.string().length(3),
    weightUnit: z.enum(["kg", "lb"]),
    logoUrl: z.string(),
    faviconUrl: z.string(),
    serviceHours: z.array(z.object({ days: z.string(), hours: z.string() })),
  }),
  brand: z.object({
    primary: z.string(), accent: z.string(), ink: z.string(), bg: z.string(),
    radius: z.number(), fontDisplay: z.string(), fontBody: z.string(),
  }),
  checkout: z.object({
    guestCheckout: z.boolean(),
    requirePhone: z.boolean(),
    askGiftMessage: z.boolean(),
    autoApplyBestCoupon: z.boolean(),
    minOrderValue: money,
    maxOrderValue: money,
    abandonMinutes: z.number().int().min(5),
    unpaidOrderMinutes: z.number().int().min(5),
    taxesIncluded: z.boolean(),
  }),
  shipping: z.object({
    freeShippingThreshold: money,
    processingTime: z.string(),
    importantNote: z.string(),
  }),
  returns: z.object({
    windowDays: z.number().int().min(0).max(90),
    refundProcessingDays: z.string(),
    nonReturnableCategories: z.array(z.string()),
    damagedReportHours: z.number().int(),
    returnShippingPaidBy: z.enum(["customer", "store"]),
    exchangesOnlyForDefective: z.boolean(),
  }),
  concierge: z.object({
    serviceFee: money,
    shippingEstimate: money,
    defaultDepositPct: z.number().int().min(0).max(100),
    quoteValidityHours: z.number().int().min(1),
    responseSlaHours: z.object({ standard: z.number(), priority: z.number(), vip: z.number() }),
  }),
  wallet: z.object({
    minTopup: money,
    maxTopup: money,
    minWithdrawal: money,
    autoApproveWithdrawalBelow: money,
  }),
  orders: z.object({
    highValueThreshold: money,
    cancelBeforeStatus: z.enum(["paid", "processing", "shipped"]),
  }),
  account: z.object({
    deletionGraceDays: z.number().int().min(0),
    passwordMinLength: z.number().int().min(6),
  }),
  tax: z.object({
    displayPricesIncTax: z.boolean(),
    chargeTaxOnShipping: z.boolean(),
    chargeTaxOnConcierge: z.boolean(),
    registeredTIN: z.string(),
    companyLegalName: z.string(),
    invoicePrefix: z.string(),
    fiscalYearStartMonth: z.number().int().min(1).max(12),
    autoRounding: z.enum(["line", "subtotal"]),
  }),
  finance: z.object({
    payoutBankName: z.string(),
    payoutAccountMasked: z.string(),
    payoutAccountName: z.string(),
    /** settlement delay after capture, in days (Paystack: T+1) */
    payoutDelayDays: z.number().int().min(0).max(30),
  }),
  legal: z.object({
    vatNumber: z.string(),
    rcNumber: z.string(),
    /** Policy copy edited in admin Settings → Legal (also mirrored on CMS pages when published). */
    terms: z.string().max(50000).default(""),
    privacy: z.string().max(50000).default(""),
    refund: z.string().max(50000).default(""),
    shipping: z.string().max(50000).default(""),
    cookies: z.string().max(50000).default(""),
  }),
  maintenance: z.object({ enabled: z.boolean(), message: z.string() }),
  /** ASL Club points (loyalty/club). Tiers + multipliers live in the ClubTier table. */
  club: z.object({
    enabled: z.boolean(),
    /** base earn: 1 point per this many naira of (subtotal − discount), then × tier multiplier */
    nairaPerPoint: z.number().int().min(1),
    /** what one point is worth (kobo) — "≈ ₦ value" on the rewards page and the 2300 liability */
    pointValueKobo: z.number().int().min(0),
    /** points expire this many months after they were earned (0 = never) */
    expiryMonths: z.number().int().min(0).max(120),
    /** "expiring soon" window on the rewards page */
    expiringSoonDays: z.number().int().min(1).max(365),
    signupBonus: z.number().int().min(0),
    reviewBonus: z.number().int().min(0),
    birthdayBonus: z.number().int().min(0),
    /** personal codes minted by coupon / shipping rewards stay valid this long */
    rewardCouponDays: z.number().int().min(1).max(730),
  }),
  /** Referral programme (loyalty/referrals) — admin /referrals → Program */
  referrals: z.object({
    enabled: z.boolean(),
    /** credit / fixed: kobo · percent: 1–100 · points: number of points */
    advocateReward: z.object({ type: z.enum(["credit", "points", "percent", "fixed"]), value: z.number().int().min(0) }),
    friendReward: z.object({ type: z.enum(["credit", "points", "percent", "fixed"]), value: z.number().int().min(0) }),
    /** friend's first paid order (subtotal − discount, kobo) must reach this */
    qualifyingSpend: money,
    /** days after delivery before a referral qualifies (null = returns.windowDays) */
    qualifyDelayDays: z.number().int().min(0).max(90).nullable(),
    cookieWindowDays: z.number().int().min(1).max(365),
    /** pending referrals with no qualifying order expire after this many days */
    pendingExpiryDays: z.number().int().min(1).max(730),
    friendCouponDays: z.number().int().min(1).max(365),
    maxRewardsPerAdvocate: z.number().int().min(0),
    requireFirstOrder: z.boolean(),
    autoApproveWithinLimit: z.boolean(),
    /** 0–100: referrals scoring at or above this are flagged for review */
    fraudScoreThreshold: z.number().int().min(0).max(100),
    landingHeadline: z.string(),
    landingSubhead: z.string(),
  }),
  app: z.object({
    minSupportedVersion: z.string(),
    latestVersion: z.string(),
    iosStoreUrl: z.string(),
    androidStoreUrl: z.string(),
    onboarding: z.array(z.object({ title: z.string(), body: z.string(), image: z.string().optional() })),
    features: z.record(z.string(), z.boolean()),
    /** platform/app-config: splash screen, home section toggles, web "download our app" offer */
    splash: z.object({ enabled: z.boolean(), image: z.string(), tagline: z.string(), durationMs: z.number().int().min(0).max(10_000) }),
    homeSections: z.record(z.string(), z.boolean()),
    downloadOffer: z.object({ enabled: z.boolean(), percent: z.number().int().min(1).max(100), label: z.string(), validDays: z.number().int().min(1).max(365) }),
  }),
  /** coming-soon drop reservations (catalog/drops) */
  drops: z.object({
    /** hours after release to pay the balance before the reservation expires */
    balanceWindowHours: z.number().int().min(1).max(24 * 30),
    /** deposit % for new drops when admin doesn't set one */
    depositPctDefault: z.number().int().min(1).max(100),
    /** D4: expired (balance never paid) → true: deposit refunded to the original payment · false: forfeited */
    depositRefundable: z.boolean(),
    /** an unpaid deposit holds the allocation this long */
    reservationHoldMinutes: z.number().int().min(5).max(24 * 60),
    /** customers can cancel (deposit back) until this many hours before release */
    cancelCutoffHours: z.number().int().min(0).max(24 * 30),
    /** where a customer cancellation refunds the deposit */
    cancelRefundTo: z.enum(["wallet", "original"]),
  }),
  /** support tickets (support/tickets): first-response SLA per priority */
  support: z.object({
    firstResponseHours: z.object({ low: z.number().min(0.25), normal: z.number().min(0.25), high: z.number().min(0.25), urgent: z.number().min(0.25) }),
    /** guest contact form / signed-in help form tickets start with this priority */
    defaultPriority: z.enum(["low", "normal", "high", "urgent"]),
  }),
  /** staff alerts (platform/notification-settings): channel config, quiet hours, digest — admin /notification-settings */
  staffAlerts: z.object({
    channels: z.object({
      email: z.object({ fromName: z.string(), fromAddress: z.string(), replyTo: z.string(), provider: z.enum(["resend", "sendgrid", "ses", "smtp"]) }),
      push: z.object({ enabled: z.boolean(), sound: z.boolean(), vibration: z.boolean() }),
      slack: z.object({ webhookUrl: z.string(), channel: z.string(), connected: z.boolean() }),
      sms: z.object({ provider: z.enum(["twilio", "africas_talking"]), senderId: z.string(), enabled: z.boolean() }),
    }),
    quietHours: z.object({ enabled: z.boolean(), start: z.string().regex(/^\d{2}:\d{2}$/), end: z.string().regex(/^\d{2}:\d{2}$/), timezone: z.string(), exceptCritical: z.boolean() }),
    digest: z.object({ enabled: z.boolean(), frequency: z.enum(["daily", "weekly"]), time: z.string().regex(/^\d{2}:\d{2}$/), day: z.string() }),
  }),
  /** In-store POS (/api/v1/pos). Messaging providers are deferred. */
  pos: z.object({
    enabled: z.boolean(),
    defaultFloat: money,
    blindClose: z.boolean(),
    cashTolerance: money,
    requireCustomerOver: money,
    couponsAtPos: z.boolean(),
    earnLoyaltyAtPos: z.boolean(),
    redeemLoyaltyAtPos: z.boolean(),
    minRedeemPoints: z.number().int().min(0),
    offlineAllowed: z.boolean(),
    offlineMaxSale: money,
    oversell: z.enum(["allow", "warn", "block"]),
    pickupsOffline: z.boolean(),
    returnWindowDays: z.number().int().min(0).max(90),
    refundApprovalOver: money,
    finalSaleCategories: z.array(z.string()),
    receiptFooter: z.string().max(2000),
    giftCardsEnabled: z.boolean(),
    autoPromosEnabled: z.boolean(),
    layawayEnabled: z.boolean(),
    /** minimum deposit as percent of basket (50 = half) */
    layawayMinDepositPct: z.number().int().min(1).max(100),
    layawayHoldDays: z.number().int().min(1).max(90),
    layawayCancelRefund: z.enum(["wallet", "original", "keep"]),
    alterationsEnabled: z.boolean(),
    freeAlterationsOver: money,
  }),
  security: z.object({
    requireAdmin2fa: z.boolean(),
    enforceStrongPasswords: z.boolean(),
    idleSignOut: z.boolean(),
  }),
} as const;

export type SettingsGroup = keyof typeof settingsSchemas;
export type SettingsOf<G extends SettingsGroup> = z.infer<(typeof settingsSchemas)[G]>;

const N = (naira: number) => naira * 100;

export const settingsDefaults: { [G in SettingsGroup]: SettingsOf<G> } = {
  profile: {
    legalName: "ASL Originals Ltd",
    displayName: "ASL ORIGINALS",
    supportEmail: "customerservice@asloriginals.com",
    supportPhone: "+234 810 123 4567",
    whatsapp: "+234 810 123 4567",
    address: "Lekki Phase 1, Lagos, Nigeria",
    city: "Lagos",
    country: "NG",
    timezone: "Africa/Lagos",
    currency: "NGN",
    weightUnit: "kg",
    logoUrl: "",
    faviconUrl: "",
    serviceHours: [
      { days: "Monday - Saturday", hours: "9:00 AM - 8:00 PM WAT" },
      { days: "Sunday", hours: "9:00 AM - 8:00 PM WAT" },
    ],
  },
  brand: { primary: "#cc5000", accent: "#cc5000", ink: "#0f0f0f", bg: "#faf8f3", radius: 4, fontDisplay: "Inter Tight", fontBody: "Inter Tight" },
  checkout: {
    guestCheckout: true,
    requirePhone: true,
    askGiftMessage: false,
    autoApplyBestCoupon: false,
    minOrderValue: 0,
    maxOrderValue: N(50_000_000),
    abandonMinutes: 60,
    unpaidOrderMinutes: 30,
    taxesIncluded: true,
  },
  shipping: {
    // U1: one threshold everywhere (announcement bar + help article value)
    freeShippingThreshold: N(150_000),
    processingTime: "All orders are processed within 24 - 48 hours (excluding weekends and public holidays).",
    importantNote:
      "Please ensure your delivery details are accurate to avoid delays. ASL ORIGINALS is not responsible for orders delayed due to incorrect or incomplete addresses provided by the customer.",
  },
  returns: {
    // U3: one return window everywhere (return-policy page value)
    windowDays: 7,
    refundProcessingDays: "5 - 10 working days",
    nonReturnableCategories: ["fragrances", "underwear", "swimwear", "personal-care"],
    damagedReportHours: 48,
    returnShippingPaidBy: "customer",
    exchangesOnlyForDefective: true,
  },
  concierge: {
    serviceFee: N(50_500),
    shippingEstimate: N(35_000),
    defaultDepositPct: 100,
    quoteValidityHours: 72,
    responseSlaHours: { standard: 48, priority: 24, vip: 12 },
  },
  wallet: { minTopup: N(500), maxTopup: N(5_000_000), minWithdrawal: N(1_000), autoApproveWithdrawalBelow: N(0) },
  orders: { highValueThreshold: N(2_000_000), cancelBeforeStatus: "shipped" },
  account: { deletionGraceDays: 30, passwordMinLength: 8 },
  tax: {
    displayPricesIncTax: true,
    chargeTaxOnShipping: true,
    chargeTaxOnConcierge: false,
    registeredTIN: "",
    companyLegalName: "ASL Originals Ltd",
    invoicePrefix: "INV-",
    fiscalYearStartMonth: 1,
    autoRounding: "subtotal",
  },
  finance: { payoutBankName: "GTBank", payoutAccountMasked: "****4021", payoutAccountName: "ASL Originals Ltd", payoutDelayDays: 1 },
  legal: { vatNumber: "", rcNumber: "", terms: "", privacy: "", refund: "", shipping: "", cookies: "" },
  maintenance: { enabled: false, message: "We're making improvements and will be back shortly." },
  club: {
    enabled: true,
    nairaPerPoint: 100,
    pointValueKobo: 500,
    expiryMonths: 24,
    expiringSoonDays: 30,
    signupBonus: 250,
    reviewBonus: 50,
    birthdayBonus: 500,
    rewardCouponDays: 90,
  },
  referrals: {
    enabled: true,
    advocateReward: { type: "credit", value: N(15_000) },
    friendReward: { type: "percent", value: 10 },
    qualifyingSpend: N(50_000),
    qualifyDelayDays: null,
    cookieWindowDays: 30,
    pendingExpiryDays: 90,
    friendCouponDays: 30,
    maxRewardsPerAdvocate: 20,
    requireFirstOrder: true,
    autoApproveWithinLimit: true,
    fraudScoreThreshold: 65,
    landingHeadline: "Share ASL. Earn credits.",
    landingSubhead: "Give friends 10% off their first order. Earn ₦15,000 in wallet credit for every qualifying purchase.",
  },
  app: {
    minSupportedVersion: "1.0.0",
    latestVersion: "1.0.0",
    iosStoreUrl: "",
    androidStoreUrl: "",
    onboarding: [
      { title: "Authentic luxury", body: "Every piece is sourced from trusted retailers and verified." },
      { title: "Fashion concierge", body: "Can't find it? Tell us what you want and we'll source it." },
      { title: "ASL Club", body: "Earn points on every order and unlock member rewards." },
    ],
    features: { concierge: true, drops: true, wallet: true, referrals: true },
    splash: { enabled: true, image: "", tagline: "Authentic luxury, delivered.", durationMs: 1800 },
    homeSections: { hero: true, announcement: true, categories: true, newArrivals: true, drops: true, brands: true, concierge: true, editorial: true },
    // web AppDownloadOffer: "10% off your first app order", saved as "App Download Reward"
    downloadOffer: { enabled: true, percent: 10, label: "App Download Reward", validDays: 30 },
  },
  // D4 default: an unpaid balance forfeits the deposit; cancelling before release refunds it (wallet = instant)
  drops: { balanceWindowHours: 72, depositPctDefault: 50, depositRefundable: false, reservationHoldMinutes: 30, cancelCutoffHours: 48, cancelRefundTo: "wallet" },
  // admin tickets mock: every ticket due 8 h after it was opened → normal = 8 h
  support: { firstResponseHours: { low: 24, normal: 8, high: 4, urgent: 1 }, defaultPriority: "normal" },
  // admin /notification-settings mock values (Slack / SMS are not wired yet: test sends are mocked)
  staffAlerts: {
    channels: {
      email: { fromName: "ASL ORIGINALS", fromAddress: "no-reply@asloriginals.online", replyTo: "concierge@asloriginals.online", provider: "smtp" },
      push: { enabled: true, sound: true, vibration: true },
      slack: { webhookUrl: "", channel: "#asl-ops", connected: false },
      sms: { provider: "twilio", senderId: "ASL", enabled: false },
    },
    quietHours: { enabled: true, start: "22:00", end: "07:00", timezone: "Africa/Lagos", exceptCritical: true },
    digest: { enabled: true, frequency: "daily", time: "08:00", day: "monday" },
  },
  pos: {
    enabled: true,
    defaultFloat: N(50_000),
    blindClose: false,
    cashTolerance: N(500),
    requireCustomerOver: N(500_000),
    couponsAtPos: true,
    earnLoyaltyAtPos: true,
    redeemLoyaltyAtPos: true,
    minRedeemPoints: 0,
    offlineAllowed: true,
    offlineMaxSale: N(1_500_000),
    oversell: "warn",
    pickupsOffline: false,
    returnWindowDays: 7,
    refundApprovalOver: N(100_000),
    finalSaleCategories: ["fragrances", "underwear", "swimwear"],
    receiptFooter: "Thank you for shopping at ASL ORIGINALS.",
    giftCardsEnabled: true,
    autoPromosEnabled: true,
    layawayEnabled: true,
    layawayMinDepositPct: 50,
    layawayHoldDays: 14,
    layawayCancelRefund: "wallet",
    alterationsEnabled: true,
    freeAlterationsOver: N(150_000),
  },
  security: { requireAdmin2fa: false, enforceStrongPasswords: true, idleSignOut: false },
};

/** Groups readable by anyone (no secrets in here). */
export const PUBLIC_GROUPS: SettingsGroup[] = [
  "profile", "brand", "checkout", "shipping", "returns", "concierge", "wallet", "account", "tax", "legal", "maintenance", "app", "drops",
];
