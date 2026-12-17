// Captures the README screenshots from the dev server's ?demo mode.
//   npm run dev            (in another terminal)
//   node scripts/screenshots.mjs [baseUrl]
// Uses the installed Microsoft Edge through playwright-core, so no browser is downloaded.

import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:5173";
const out = resolve(import.meta.dirname, "../../docs/screenshots");
mkdirSync(out, { recursive: true });

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
// Map tiles stream in after "load"; there is no app-level signal for "map drawn".
const MAP_SETTLE_MS = 7000;

const browser = await chromium.launch({
  channel: "msedge",
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});

async function page(viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, colorScheme: "dark" });
  return context.newPage();
}

async function shot(p, name) {
  await p.screenshot({ path: `${out}/${name}.png` });
  console.log(`wrote ${name}.png`);
}

async function open(p, path, settle = 1500) {
  await p.goto(`${base}${path}`, { waitUntil: "load" });
  await p.waitForTimeout(settle);
}

// Bystander report
{
  const p = await page(PHONE);
  await open(p, "/?demo");
  await shot(p, "report-ask");

  const chip = p.getByRole("button", { name: /Not responding/ });
  await chip.scrollIntoViewIfNeeded();
  await chip.click();
  await p.waitForTimeout(400);
  await shot(p, "report-danger-flags");

  await p.getByRole("button", { name: /Send their location/ }).click();
  await p.waitForTimeout(1500);
  await p.evaluate(() => window.scrollTo(0, 0));
  await shot(p, "report-result-112");

  await open(p, "/?demo");
  await p.getByRole("button", { name: /Send their location/ }).click();
  await p.waitForTimeout(1500);
  await p.evaluate(() => window.scrollTo(0, 0));
  await shot(p, "report-result");
  await p.context().close();
}

// Responder
{
  const p = await page(PHONE);
  await open(p, "/case/demo?demo#r=caretaker%23011%23Agency&c=demo", MAP_SETTLE_MS);
  await shot(p, "responder-case");

  await p.getByRole("button", { name: /I'll go/ }).click();
  await p.waitForTimeout(1200);
  const heading = p.getByText("When you get there", { exact: true });
  await heading.scrollIntoViewIfNeeded();
  await p.evaluate(() => window.scrollBy(0, -16));
  await shot(p, "responder-outcome");
  await p.context().close();
}

// Operator console
{
  const p = await page(DESKTOP);
  await open(p, "/console?demo", MAP_SETTLE_MS);
  await shot(p, "console-map");

  await open(p, "/console/outbox?demo");
  await shot(p, "console-outbox");

  await open(p, "/console/volunteers?demo");
  await shot(p, "console-volunteers");
  await p.context().close();
}

// Volunteer
{
  const p = await page(PHONE);
  await open(p, "/volunteer?demo");
  await shot(p, "volunteer-intro");

  await p.getByRole("button", { name: /I have an account: sign in/ }).click();
  await p.locator('input[type="email"]').fill("approved@demo.test");
  await p.locator('input[type="password"]').fill("winter-night-1");
  await p.getByRole("button", { name: /^साइन इन करें\s*Sign in$/ }).click();
  await p.waitForTimeout(MAP_SETTLE_MS);
  await shot(p, "volunteer-profile");
  await p.context().close();
}

await browser.close();
