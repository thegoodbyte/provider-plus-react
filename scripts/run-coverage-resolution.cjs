const { running, stopChildren, probeFixtureListener } = require("./coverage-process.cjs");
// Default failure survives even an unexpected exit during asynchronous teardown.
process.exitCode = 1;
/* Reproducible no-skip coverage for suites formerly gated by private snapshots or
 * missing ticket fixtures. Requires built matching API, disposable loopback Mongo,
 * admin production server, admin/IR Vite harnesses and public invoice renderer.
 * These explicit URLs allow CI/release orchestration to own builds and processes.
 * This runner owns only its synthetic API fixture children and cleans them up. */
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os"),
  net = require("node:net"),
  { spawn, execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, ".."),
  children = [];
const required = [
  "TEST_API_CHECKOUT",
  "TEST_MONGO_URL",
  "PLAYWRIGHT_BASE_URL",
  "PLAYWRIGHT_FIXTURE_BASE_URL",
  "CLIENT_PORTAL_FIXTURE_BASE_URL",
  "INVOICE_CLIENT_WEBSITE_URL",
];
const freePort = () =>
  new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const n = s.address().port;
      s.close(() => resolve(n));
    });
  });
function loopback(value, protocol) {
  const u = new URL(value);
  if (
    !["127.0.0.1", "localhost", "[::1]"].includes(u.hostname) ||
    u.protocol !== protocol ||
    u.username ||
    u.password
  )
    throw Error(
      "Synthetic coverage only permits loopback " + protocol + " endpoints",
    );
  return u;
}
function start(args, cwd, env, log) {
  const fd = fs.openSync(log, "w"),
    p = spawn(process.execPath, args, { cwd, env, stdio: ["ignore", fd, fd] });
  fs.closeSync(fd);
  children.push(p);
  return p;
}
async function ready(p, file, port) {
  for (let i = 0; i < 400; i++) {
    if (!running(p)) throw Error("Fixture exited " + p.exitCode + ": " + file);
    if (fs.existsSync(file)) {
      try {
        const data = JSON.parse(fs.readFileSync(file));
        // Some existing fixtures deliberately bind port zero. The published
        // loopback URL is authoritative, rather than the requested hint.
        await probeFixtureListener(data);
        return data;
      } catch {}
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw Error("Fixture readiness timeout: " + file);
}
const factory = {
  "payment-request-sharing": ["payment-request-sharing", "PAYMENT_SHARE_FIXTURE"],
  "paid-request-booking": ["paired-balance-booking", "PAID_BOOKING_FIXTURE"],
  "booking-reschedule-stay": [
    "booking-reschedule-stay",
    "RESCHEDULE_STAY_FIXTURE",
  ],
  "required-room-type": ["required-room-type", "REQUIRED_ROOM_FIXTURE"],
  "itemized-invoice": ["invoice-drafts", "ITEMIZED_INVOICE_FIXTURE"],
  "payment-consent-policy": [
    "payment-consent-policy",
    "PAYMENT_CONSENT_FIXTURE",
  ],
  "screening-workspace": ["screening-workspace", "SCREENING_WORKSPACE_FIXTURE"],
  "settled-scratchpad": ["settled-scratchpad", "SETTLED_SCRATCHPAD_FIXTURE"],
  "task-identity": ["task-identity", "TASK_IDENTITY_FIXTURE"],
  "task-assignment": ["task-assignment", "TASK_ASSIGNMENT_FIXTURE"],
  "task-inline": ["task-inline", "TASK_INLINE_FIXTURE"],
  "balance-reminder": ["balance-reminder", "BALANCE_REMINDER_FIXTURE"],
  "gbp-currency": ["gbp-currency", "GBP_CURRENCY_FIXTURE"],
  "client-contact-card": ["client-contact-card", "CONTACT_CARD_FIXTURE"],
};
const legacy = {
  "medical-advisor-handoff": "MEDICAL_HANDOFF_FIXTURE",
  "booking-request-discovery": "PPVC901_FIXTURE",
  "payment-booking-integrity": "PPVC902_FIXTURE",
  "request-first-booking": "PPVC903_FIXTURE",
  "request-currency": "PPVC899_FIXTURE",
  "legacy-referral-payments": "PPVC821_FIXTURE",
  "medical-work-mode": "MEDICAL_WORK_FIXTURE",
  "work-modes": "WORK_MODES_FIXTURE",
  languages: "LANGUAGES_FIXTURE_PATH",
  "deferred-balance": "DEFERRED_BALANCE_FIXTURE",
  "request-booking-state": "REQUEST_BOOKING_STATE_FIXTURE",
  "integration-calls": "INTEGRATION_CALLS_FIXTURE",
  "canonical-ekg": "EKG_FIXTURE",
  "payment-booking-linking": "PPVC920_FIXTURE",
  "booster-offers": "BOOSTER_FIXTURE_FILE",
  "receipt-split": "PPVC918_FIXTURE",
  "referral-report-pages": "PPVC893_FIXTURE",
};
const files = [
  "booking-date-prefill",
  "booking-request-discovery",
  "booking-reschedule-stay",
  "client-management",
  "client-tasks-local",
  "configurable-languages",
  "forms-validation",
  "itemized-invoice",
  "lazy-routes",
  "legacy-referral-payments",
  "medical-work-mode",
  "mrr-follow-up-persistence",
  "mrr-whatsapp-save-contract",
  "navigation",
  "paid-request-booking",
  "paired-balance-booking",
  "payment-booking-integrity",
  "payment-booking-linking",
  "payment-consent-policy",
  "payments",
  "receipt-split",
  "referral-date-packages",
  "referral-history",
  "request-booking-settlement",
  "request-currency-payment",
  "request-first-booking",
  "required-room-type",
  "retreat-management",
  "screening-room-validation",
  "screening-workspace",
  "settled-scratchpad",
  "task-identity",
  "task-assignment",
  "medical-advisor-handoff",
