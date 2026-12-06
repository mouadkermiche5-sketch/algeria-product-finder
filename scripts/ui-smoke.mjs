// Browser smoke test (needs Playwright installed globally or in the project).
// Usage: BASE=http://localhost:3100 SHOTS=/some/dir node scripts/ui-smoke.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.env.BASE || "http://localhost:3100";
const SHOTS = process.env.SHOTS || "/tmp/apf-shots";
fs.mkdirSync(SHOTS, { recursive: true });
let passed = 0, failed = 0;
const check = (name, cond, extra) => { if (cond) { passed++; console.log("  ok   " + name); } else { failed++; console.log("  FAIL " + name + (extra ? " -> " + extra : "")); } };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const consoleErrors = [];
page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
page.on("pageerror", (e) => consoleErrors.push("pageerror: " + e.message));
const shot = (n) => page.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });

try {
  console.log("# auth flow");
  await page.goto(BASE + "/");
  check("signed-out visitor is redirected to /login", page.url().endsWith("/login"), page.url());
  await page.fill("#email", "wrong@example.com"); await page.fill("#password", "badbadbad");
  await page.click("button:has-text('Sign in')");
  await page.waitForSelector("[role=alert]:has-text('Invalid email or password')");
  check("bad login shows an inline error", true);
  await shot("01-login");
  await page.goto(BASE + "/register");
  await page.fill("#name", "UI Tester"); await page.fill("#email", `ui${Date.now()}@example.com`); await page.fill("#password", "supersecret1");
  await page.click("button:has-text('Create account')");
  await page.waitForURL(BASE + "/");
  check("registration lands on the dashboard", (await page.textContent("h1")) === "Dashboard");
  check("empty state invites adding a first product", await page.isVisible("text=No products yet"));
  check("placeholder-rate warning is shown", await page.isVisible("text=Confirm your USD"));
  await shot("02-dashboard-empty");

  console.log("# settings");
  await page.click("nav >> text=Settings");
  await page.waitForSelector("#rate");
  await page.fill("#rate", "250"); await page.fill("#del", "600"); await page.fill("#ads", "700");
  await page.click("button:has-text('Save settings')");
  await page.waitForSelector("text=Settings saved");
  await page.reload();
  check("settings persist after reload", (await page.inputValue("#rate")) === "250" && (await page.inputValue("#del")) === "600");
  check("placeholder warning gone after confirming the rate", !(await page.isVisible("text=This rate is a placeholder")));
  await page.fill("#rate", "0"); await page.click("button:has-text('Save settings')");
  await page.waitForSelector("[role=alert]:has-text('greater')").catch(() => {});
  check("invalid rate (0) is rejected with a message", await page.locator("[role=alert]").count() > 0);
  await page.fill("#rate", "250"); await page.click("button:has-text('Save settings')"); await page.waitForSelector("text=Settings saved");
  await page.fill("#cn", "Seasonal Gifts"); await page.fill("#cna", "هدايا"); await page.click("button:has-text('Add category')");
  await page.waitForSelector("li:has-text('Seasonal Gifts')");
  check("category can be added", true);
  await shot("03-settings");

  console.log("# create product");
  await page.click("nav >> text=Add product");
  await page.waitForSelector("#nameFr");
  check("delivery/ad defaults are prefilled from settings", (await page.inputValue("#deliveryCostDzd")) === "600" && (await page.inputValue("#adCostPerOrderDzd")) === "700");
  await page.click("button:has-text('Create product') >> nth=0");
  await page.waitForSelector("text=French name is required");
  check("client-side validation blocks an empty name", true);
  await page.fill("#nameFr", "Mini projecteur LED"); await page.fill("#nameAr", "جهاز عرض صغير");
  await page.selectOption("#categoryId", { label: "Home & Kitchen — المنزل والمطبخ" });
  await page.fill("#supplierName", "Shenzhen Light"); await page.fill("#supplierUrl", "https://example.com/item/1");
  await page.fill("#tags", "Gadget, LED");
  await page.fill("#chinaPriceUsd", "4"); await page.fill("#shippingCostUsd", "1"); await page.fill("#customsCostUsd", "0.5"); await page.fill("#sellingPriceDzd", "3500");
  await page.waitForTimeout(150);
  const preview = await page.textContent("[aria-live=polite]");
  // landed = 5.5*250 = 1375; net = 3500-1375-600-700 = 825 ; margin 23.6%
  check("live profit preview computes from the form", preview.includes("1,375") && preview.includes("825") && preview.includes("23.6%"), preview);
  await page.fill("#weightGrams", "200"); await page.fill("#lengthCm", "10"); await page.fill("#widthCm", "10"); await page.fill("#heightCm", "5");
  await page.selectOption("#solvesProblem", "true"); await page.selectOption("#seasonality", "SEASONAL"); await page.fill("#seasonNote", "Ramadan");
  await page.fill("#problemSolved", "Watching films outdoors"); await page.fill("#targetAudience", "Young families");
  await shot("04-form");
  await page.click("button:has-text('Create product') >> nth=0");
  await page.waitForURL(/\/products\/(?!new)[a-z0-9]+$/);
  check("created product opens its detail page", (await page.textContent("h1")).includes("Mini projecteur LED"));
  check("Arabic name is displayed RTL", (await page.getAttribute("p[lang=ar]", "dir")) === "rtl");
  check("tags are normalised to lowercase", await page.isVisible("text=#gadget"));
  const url = page.url();

  console.log("# evidence + score");
  check("score is provisional while evidence is missing", await page.isVisible("text=Not enough data"));
  for (const [k, r] of [["DEMAND", 4], ["COMPETITION", 2], ["ADVERTISING", 5], ["UNIQUENESS", 3]]) {
    await page.locator(`input[name='r-${k}']`).nth(r - 1).check({ force: true });
  }
  await page.fill("#ev-COMPETITION", "9 active ads in Meta Ad Library (DZ), 2026-12-05");
  await page.click("button:has-text('Save evidence')");
  await page.waitForSelector("text=Market evidence saved");
  await page.waitForTimeout(200);
  check("score becomes meaningful with full coverage", await page.isVisible("text=Data coverage") && (await page.textContent("[aria-labelledby=score]")).includes("100%"));
  check("no AI share notice when everything is user-entered", !(await page.isVisible("text=are AI estimates")));
  await page.reload();
  check("evidence persists after reload", (await page.inputValue("#ev-COMPETITION")).includes("Meta Ad Library"));
  const links = await page.locator("a:has-text('Meta Ad Library')").first().getAttribute("href");
  check("research link targets Algeria with the product name", links.includes("country=DZ") && links.includes("Mini%20projecteur%20LED"));
  check("external links open safely", (await page.locator("a[href*='facebook.com/ads']").first().getAttribute("rel")) === "noopener noreferrer");
  await shot("05-detail-manual");

  console.log("# AI analysis");
  await page.click("button:has-text('Generate AI analysis')");
  await page.waitForSelector("text=AI estimate, not market data", { timeout: 20000 });
  check("AI report renders with a prominent estimate banner", true);
  check("profit at suggested price is computed by the app", await page.isVisible("text=calculated by the app"));
  check("Arabic hooks render RTL", (await page.locator("li span[lang=ar]").first().getAttribute("dir")) === "rtl");
  await page.click("button:has-text('Apply selected estimates')");
  await page.waitForSelector("text=Kept");
  check("applying AI estimates keeps user-entered values (reports what it kept)", true);
  check("manual ratings stay 'Entered'", !(await page.isVisible("text=This rating is an AI guess")));
  await shot("06-detail-ai");

  console.log("# edit + status");
  await page.goto(url + "/edit");
  await page.waitForSelector("#nameFr");
  check("edit form is prefilled", (await page.inputValue("#nameFr")) === "Mini projecteur LED" && (await page.inputValue("#chinaPriceUsd")) === "4");
  await page.fill("#sellingPriceDzd", "4000");
  await page.selectOption("#status", "AWAITING_TEST");
  await page.click("button:has-text('Save changes') >> nth=0");
  await page.waitForURL(url);
  check("edit saved and status shown", await page.isVisible("text=Awaiting test") && (await page.textContent("main")).includes("4,000 DZD"));
  page.once("dialog", (d) => d.accept("Too saturated"));
  await page.selectOption("#status-quick", "REJECTED");
  await page.waitForSelector("text=Rejected: Too saturated");
  check("rejecting prompts for and stores a reason", true);
  await page.selectOption("#status-quick", "APPROVED"); await page.waitForSelector("text=Status: Approved");

  console.log("# list");
  // add a second product quickly
  await page.goto(BASE + "/products/new"); await page.fill("#nameFr", "Tapis de yoga"); await page.click("button:has-text('Create product') >> nth=0"); await page.waitForURL(/\/products\/(?!new)[a-z0-9]+$/);
  await page.goto(BASE + "/products");
  await page.waitForSelector("table tbody tr");
  check("list shows both products", (await page.locator("table tbody tr").count()) === 2);
  await page.fill("#f-q", "projecteur");
  await page.waitForFunction(() => document.querySelectorAll("table tbody tr").length === 1);
  check("search filters the list and updates the URL", page.url().includes("q=projecteur"));
  await page.fill("#f-q", "");
  await page.selectOption("#f-status", "APPROVED");
  await page.waitForFunction(() => document.querySelectorAll("table tbody tr").length === 1);
  check("status filter works", (await page.textContent("table tbody")).includes("Mini projecteur"));
  await page.click("button:has-text('Export')");
  const csvHref = await page.locator("a:has-text('CSV')").getAttribute("href");
  await page.keyboard.press("Escape");
  check("Escape closes the export menu", !(await page.isVisible("a:has-text('CSV')")));
  check("export link carries the active filter", csvHref.includes("format=csv") && csvHref.includes("status=APPROVED"), csvHref);
  await shot("07-list");
  await page.click("text=Clear filters");
  await page.waitForFunction(() => document.querySelectorAll("table tbody tr").length === 2);
  const dl = page.waitForEvent("download");
  await page.click("button:has-text('Export')"); await page.click("a:has-text('Excel (.xlsx)')");
  const d = await dl;
  check("Excel export downloads a file", d.suggestedFilename().endsWith(".xlsx"), d.suggestedFilename());
  const dl2 = page.waitForEvent("download");
  await page.goto(url).catch(() => {}); 
  await page.click("a:has-text('PDF report')").catch(() => {});
  const d2 = await dl2.catch(() => null);
  check("product PDF report downloads", !!d2 && d2.suggestedFilename().endsWith(".pdf"));

  console.log("# dashboard with data");
  await page.goto(BASE + "/");
  await page.waitForSelector("text=Best opportunities").catch(() => {});
  check("dashboard totals reflect the data", (await page.textContent("main")).includes("Products researched"));
  await shot("08-dashboard");

  console.log("# mobile");
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(BASE + "/products"); await page.waitForSelector("ul li a");
  check("list uses cards on mobile (table hidden)", !(await page.isVisible("table")));
  check("no horizontal overflow on mobile list", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await shot("09-mobile-list");
  await page.goto(url);
  check("no horizontal overflow on mobile detail", await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), await page.evaluate(() => document.documentElement.scrollWidth));
  await shot("10-mobile-detail");
  await page.click("button[aria-label='Toggle menu']");
  check("mobile menu opens", await page.isVisible("nav[aria-label=Main]:visible >> text=Settings"));
  await shot("11-mobile-menu");
  await page.click("nav[aria-label=Main]:visible >> text=Sign out");
  await page.waitForURL(/\/login/);
  check("sign out returns to login", true);
  await page.goto(BASE + "/products");
  check("protected page redirects after sign out", page.url().includes("/login"));
} catch (e) {
  failed++; console.log("  FAIL uncaught: " + e.message.split("\n")[0]);
  await shot("zz-failure").catch(() => {});
}
// the single 400 is the deliberate invalid-rate (0) check above
let seen400 = false;
const real = consoleErrors.filter((e) => { if (/status of 400/.test(e) && !seen400) { seen400 = true; return false; } return !/status of 401/.test(e); });
check("no unexpected browser console errors", real.length === 0, real.slice(0, 3).join(" | "));
await browser.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
