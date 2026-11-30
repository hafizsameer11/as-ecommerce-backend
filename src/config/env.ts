import { z } from "zod";

/** exported for tests (cross-field rules: Paystack key, mock gateway in production) */
export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),
  APP_URL: z.string().url().default("http://localhost:4000"),
  /** customer website (links in emails: pay draft orders, recover carts, track orders) */
  WEB_URL: z.string().url().default("http://localhost:3000"),
  /** admin app (absolute links in staff alert e-mails) */
  ADMIN_URL: z.string().url().default("http://localhost:3001"),
  /** Expo / native deep-link scheme (password reset, payment return) */
  MOBILE_APP_SCHEME: z.string().min(1).default("asloriginals"),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().default(""),
  /** GET /metrics needs `Authorization: Bearer <token>` when set (always set it in production) */
  METRICS_TOKEN: z.string().optional(),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().default("15m"),
  JWT_REFRESH_TTL_DAYS: z.coerce.number().default(30),
  STORAGE_DRIVER: z.enum(["local"]).default("local"),
  UPLOAD_DIR: z.string().default("./uploads"),
  PUBLIC_UPLOAD_URL: z.string().default("http://localhost:4000/uploads"),
  PAYMENT_PROVIDER: z.enum(["mock", "paystack"]).default("mock"),
  /** mock gateway webhook secret (Paystack signs webhooks with PAYSTACK_SECRET_KEY) */
  PAYMENT_WEBHOOK_SECRET: z.string().min(8).default("dev-webhook-secret"),
  PAYSTACK_SECRET_KEY: z.string().regex(/^sk_(test|live)_\w+$/, "must look like sk_test_… or sk_live_…").optional(),
  PAYSTACK_PUBLIC_KEY: z.string().regex(/^pk_(test|live)_\w+$/, "must look like pk_test_… or pk_live_…").optional(),
  /** where Paystack sends the customer after paying (default: the dashboard setting) */
  PAYSTACK_CALLBACK_URL: z.string().url().optional(),
  /** production with the mock gateway (staging/demo only) */
  ALLOW_MOCK_PAYMENTS: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  MAIL_FROM: z.string().default("ASL ORIGINALS <no-reply@asloriginals.com>"),
  SMTP_HOST: z.string().default("localhost"),
  SMTP_PORT: z.coerce.number().default(1025),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMS_PROVIDER: z.enum(["mock"]).default("mock"),
  PUSH_PROVIDER: z.enum(["mock", "expo"]).default("mock"),
  /** WhatsApp Business via WATI (wati.io). mock = log only. */
  WHATSAPP_PROVIDER: z.enum(["mock", "wati"]).default("mock"),
  /** e.g. https://live-mt-server.wati.io/123456 — from the WATI dashboard */
  WATI_API_ENDPOINT: z.string().url().optional(),
  WATI_API_TOKEN: z.string().min(8).optional(),
  /** JSON map of our MessageTemplate codes → WATI/Meta template names */
  WATI_TEMPLATE_MAP: z.string().optional(),
  /** Fallback Meta-approved template when a code has no map entry (session-less sends) */
  WATI_DEFAULT_TEMPLATE: z.string().optional(),
  /** Parameter name on the default template that receives the rendered body text */
  WATI_DEFAULT_TEMPLATE_PARAM: z.string().default("body"),
  LOG_LEVEL: z.string().default("info"),
  /** When true on boot, upsert seed admin password from SEED_ADMIN_* (off by default — never overwrite prod passwords) */
  SEED_ADMIN_RESET: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
  SEED_ADMIN_EMAIL: z.string().email().default("admin@asloriginals.com"),
  SEED_ADMIN_PASSWORD: z.string().min(8).default("ChangeMe123!"),
  /** Optional: enable POST /admin/auth/bootstrap only when set in host env */
  ADMIN_BOOTSTRAP_SECRET: z.string().min(16).optional(),
}).superRefine((e, ctx) => {
  if (e.PAYMENT_PROVIDER === "paystack" && !e.PAYSTACK_SECRET_KEY)
    ctx.addIssue({ code: "custom", path: ["PAYSTACK_SECRET_KEY"], message: "required when PAYMENT_PROVIDER=paystack" });
  if (e.PAYMENT_PROVIDER === "mock" && e.NODE_ENV === "production" && !e.ALLOW_MOCK_PAYMENTS)
    ctx.addIssue({ code: "custom", path: ["PAYMENT_PROVIDER"], message: "the mock gateway takes no real money: set PAYMENT_PROVIDER=paystack (or ALLOW_MOCK_PAYMENTS=true for a demo)" });
  if (e.WHATSAPP_PROVIDER === "wati") {
    if (!e.WATI_API_ENDPOINT)
      ctx.addIssue({ code: "custom", path: ["WATI_API_ENDPOINT"], message: "required when WHATSAPP_PROVIDER=wati" });
    if (!e.WATI_API_TOKEN)
      ctx.addIssue({ code: "custom", path: ["WATI_API_TOKEN"], message: "required when WHATSAPP_PROVIDER=wati" });
  }
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("❌ Invalid environment configuration:");
  for (const issue of parsed.error.issues) console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
  process.exit(1);
}

export const env = parsed.data;
export const isTest = env.NODE_ENV === "test";
export const isProd = env.NODE_ENV === "production";
