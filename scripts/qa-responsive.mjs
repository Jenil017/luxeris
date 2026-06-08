// Industry-grade responsive QA harness.
//
//   node scripts/qa-responsive.mjs
//
// Drives a real Chromium across mobile/tablet viewports and, per page:
//   • detects horizontal overflow + pinpoints the offending elements
//   • flags interactive controls below the 44px (and 24px WCAG 2.2) tap target
//   • records JS/console errors
//   • saves screenshots for visual review (qa-screenshots/)
// Results land in qa-report.json and a compact console summary.

import { chromium, devices } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.QA_BASE || "http://localhost:3100";
const OUT = path.resolve("qa-screenshots");
fs.mkdirSync(OUT, { recursive: true });

const VIEWPORTS = [
  { name: "sm320", width: 320, height: 640 },
  { name: "and360", width: 360, height: 800 },
  { name: "se375", width: 375, height: 667 },
  { name: "ip390", width: 390, height: 844 },
  { name: "lg414", width: 414, height: 896 },
  { name: "tab768", width: 768, height: 1024 },
];

const SHOT_PRIMARY = 390; // screenshot every route at this width
const SHOT_EXTRA_ROUTES = new Set(["home", "shop", "product", "login", "cart"]);
const SHOT_EXTRA_WIDTHS = new Set([320, 768]);

const SEED_CART = [
  {
    key: "pomegranate-night-cream-retinol-bakuchiol__default",
    slug: "pomegranate-night-cream-retinol-bakuchiol",
    name: "Pomegranate Youth Renewal Night Cream",
    image: "/products/pomegranate-night-cream-retinol-bakuchiol/1.jpg",
    price: 699,
    mrp: 999,
    qty: 2,
  },
  {
    key: "rosemary-hair-growth-shampoo__default",
    slug: "rosemary-hair-growth-shampoo",
    name: "Rosemary Hair Growth Shampoo",
    image: "/products/rosemary-hair-growth-shampoo/1.jpg",
    price: 499,
    mrp: 699,
    qty: 1,
  },
];

const auditFn = () => {
  const winW = window.innerWidth;
  const docW = document.documentElement.scrollWidth;
  const overflow = docW - winW;

  const offenders = [];
  if (overflow > 1) {
    for (const el of document.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.right > winW + 1 || r.left < -1) {
        const cls =
          typeof el.className === "string" ? el.className.slice(0, 70) : "";
        offenders.push({
          tag: el.tagName.toLowerCase(),
          cls,
          left: Math.round(r.left),
          right: Math.round(r.right),
          width: Math.round(r.width),
          text: (el.textContent || "").trim().slice(0, 35),
        });
      }
    }
    offenders.sort((a, b) => b.right - a.right);
  }

  const tapTooSmall = [];
  const sel = 'a, button, [role="button"], input:not([type="hidden"]), select, textarea, summary';
  for (const el of document.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const st = getComputedStyle(el);
    if (st.visibility === "hidden" || st.display === "none") continue;
    // Inline text links inside a paragraph/list copy are exempt (WCAG 2.2).
    const inlineLink =
      el.tagName === "A" &&
      el.closest("p, li, blockquote, figcaption, span") &&
      !el.querySelector("svg, img");
    const min = Math.min(r.width, r.height);
    if (min < 44 && !inlineLink) {
      tapTooSmall.push({
        tag: el.tagName.toLowerCase(),
        w: Math.round(r.width),
        h: Math.round(r.height),
        crit: min < 24,
        label: (el.getAttribute("aria-label") || el.textContent || "")
          .trim()
          .slice(0, 30),
      });
    }
  }

  return {
    overflow,
    docW,
    winW,
    offenders: offenders.slice(0, 12),
    tapTooSmall,
    tapCrit: tapTooSmall.filter((t) => t.crit).length,
  };
};

async function discoverProductPath(browser) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  let href = "/products/pomegranate-night-cream-retinol-bakuchiol";
  try {
    await page.goto(`${BASE}/shop`, { waitUntil: "load", timeout: 30000 });
    await page.waitForTimeout(600);
    const found = await page.evaluate(() => {
      const a = document.querySelector('a[href^="/products/"]');
      return a ? a.getAttribute("href") : null;
    });
    if (found) href = found;
  } catch {}
  await ctx.close();
  return href;
}

async function main() {
  const browser = await chromium.launch();
  const productPath = await discoverProductPath(browser);

  const ROUTES = [
    { path: "/", name: "home" },
    { path: "/shop", name: "shop" },
    { path: "/shop?category=skincare", name: "shop-skincare" },
    { path: productPath, name: "product" },
    { path: "/cart", name: "cart" },
    { path: "/login", name: "login" },
    { path: "/signup", name: "signup" },
    { path: "/forgot-password", name: "forgot-password" },
    { path: "/about", name: "about" },
    { path: "/contact", name: "contact" },
    { path: "/track-order", name: "track-order" },
    { path: "/shipping", name: "shipping" },
    { path: "/returns", name: "returns" },
    { path: "/privacy", name: "privacy" },
    { path: "/terms", name: "terms" },
    { path: "/admin/login", name: "admin-login" },
  ];

  const report = [];

  for (const route of ROUTES) {
    for (const vp of VIEWPORTS) {
      const isMobile = vp.width <= 600;
      const ctx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: 1,
        isMobile,
        hasTouch: isMobile,
      });
      if (route.name === "cart") {
        await ctx.addInitScript((cart) => {
          localStorage.setItem("luxe.cart.v1", JSON.stringify(cart));
        }, SEED_CART);
      }
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e).slice(0, 120)));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text().slice(0, 120));
      });

      let ok = true;
      try {
        await page.goto(`${BASE}${route.path}`, {
          waitUntil: "load",
          timeout: 30000,
        });
        await page.waitForTimeout(500);
      } catch (e) {
        ok = false;
        errors.push(`NAV: ${String(e).slice(0, 100)}`);
      }

      const audit = ok ? await page.evaluate(auditFn) : {};

      const shoot =
        vp.width === SHOT_PRIMARY ||
        (SHOT_EXTRA_ROUTES.has(route.name) && SHOT_EXTRA_WIDTHS.has(vp.width));
      if (ok && shoot) {
        await page.screenshot({
          path: path.join(OUT, `${route.name}__${vp.width}.png`),
          fullPage: true,
        });
      }

      report.push({
        route: route.name,
        path: route.path,
        vw: vp.width,
        ok,
        overflow: audit.overflow ?? null,
        offenders: audit.offenders ?? [],
        tapTooSmall: audit.tapTooSmall ?? [],
        tapCrit: audit.tapCrit ?? 0,
        errors: [...new Set(errors)],
      });

      await ctx.close();
    }
  }

  // --- Install-prompt card (the new /login feature) across platforms ---
  // iOS variant (manual instructions)
  {
    const ctx = await browser.newContext({ ...devices["iPhone 13"] });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/login`, { waitUntil: "load" });
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT, "install-ios__390.png") });
    await ctx.close();
  }
  // Android/Chromium variant (install button) — trigger synthetic event
  for (const w of [320, 390]) {
    const ctx = await browser.newContext({
      viewport: { width: w, height: 800 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/login`, { waitUntil: "load" });
    await page.waitForTimeout(500);
    await page.evaluate(() => {
      const e = new Event("beforeinstallprompt");
      e.prompt = async () => {};
      e.userChoice = Promise.resolve({ outcome: "dismissed" });
      window.dispatchEvent(e);
    });
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, `install-android__${w}.png`) });
    await ctx.close();
  }

  // --- Mobile nav menu open state ---
  {
    const ctx = await browser.newContext({
      viewport: { width: 360, height: 800 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/`, { waitUntil: "load" });
    await page.waitForTimeout(400);
    await page.click('button[aria-label="Open menu"]').catch(() => {});
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, "nav-open__360.png") });
    await ctx.close();
  }

  // --- Cart drawer open state ---
  {
    const ctx = await browser.newContext({
      viewport: { width: 375, height: 812 },
      isMobile: true,
      hasTouch: true,
    });
    await ctx.addInitScript((cart) => {
      localStorage.setItem("luxe.cart.v1", JSON.stringify(cart));
    }, SEED_CART);
    const page = await ctx.newPage();
    await page.goto(`${BASE}/`, { waitUntil: "load" });
    await page.waitForTimeout(500);
    await page.click('button[aria-label^="Open bag"]').catch(() => {});
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, "cart-drawer__375.png") });
    await ctx.close();
  }

  await browser.close();

  fs.writeFileSync("qa-report.json", JSON.stringify(report, null, 2));

  // ---- compact console summary ----
  const overflowHits = report.filter((r) => r.ok && r.overflow > 1);
  const errHits = report.filter((r) => r.errors.length);
  console.log("\n===== RESPONSIVE QA SUMMARY =====");
  console.log(`pages tested: ${report.length} (route × viewport)`);
  console.log(`\n-- HORIZONTAL OVERFLOW (${overflowHits.length}) --`);
  for (const r of overflowHits) {
    console.log(`  ✗ ${r.route} @${r.vw}px  +${r.overflow}px`);
    for (const o of r.offenders.slice(0, 3)) {
      console.log(
        `      ${o.tag}.${o.cls}  right=${o.right} w=${o.width} "${o.text}"`,
      );
    }
  }
  if (!overflowHits.length) console.log("  ✓ none");

  console.log(`\n-- CRITICAL TAP TARGETS (<24px) --`);
  const tapCrit = report.filter((r) => r.tapCrit > 0);
  for (const r of tapCrit) {
    const items = r.tapTooSmall.filter((t) => t.crit);
    console.log(
      `  ✗ ${r.route} @${r.vw}px: ` +
        items.map((t) => `${t.tag}(${t.w}×${t.h}) "${t.label}"`).join(", "),
    );
  }
  if (!tapCrit.length) console.log("  ✓ none");

  console.log(`\n-- SUB-44px TAP TARGETS (advisory, @390 only) --`);
  for (const r of report.filter((r) => r.vw === 390 && r.tapTooSmall.length)) {
    const u = [
      ...new Set(
        r.tapTooSmall.map((t) => `${t.tag}(${t.w}×${t.h}) "${t.label}"`),
      ),
    ];
    console.log(`  • ${r.route}: ${u.slice(0, 8).join(", ")}`);
  }

  console.log(`\n-- JS / CONSOLE ERRORS --`);
  for (const r of errHits) {
    console.log(`  ✗ ${r.route} @${r.vw}px: ${r.errors.join(" | ")}`);
  }
  if (!errHits.length) console.log("  ✓ none");
  console.log("\nScreenshots → qa-screenshots/   Full data → qa-report.json");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
