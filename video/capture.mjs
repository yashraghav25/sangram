// Records real footage of the live site for the demo video (video/capture/*.webm).
//   node video/capture.mjs        (from the repo root; needs web/node_modules)
// Reports made here are real: the script prints their case ids so they can be deleted afterwards.

import { execFileSync } from "node:child_process";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const require = createRequire(resolve("web/package.json"));
const { chromium } = require("playwright-core");

const SITE = "https://main.d2kt9c7za44uyj.amplifyapp.com";
const CONSOLE = process.env.CONSOLE_URL ?? "http://localhost:5173";
const OUT = resolve("video/capture");
const AWS = "C:/Users/ragha/AppData/Local/Programs/Amazon/AWSCLIV2/aws.exe";
const REPORTS_TABLE = "sangram-ReportsTable-1TEYCBLW9IBWP";
const OLD_DELHI_GATE = { latitude: 28.6608, longitude: 77.2269 };
const KASHMERE_GATE = { latitude: 28.6676, longitude: 77.2282 };
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  channel: "msedge",
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const caseIds = [];

async function phone(lang, geolocation) {
  const context = await browser.newContext({
    viewport: PHONE,
    deviceScaleFactor: 2,
    locale: lang === "hi" ? "hi-IN" : "en-IN",
    geolocation,
    permissions: geolocation ? ["geolocation"] : [],
    colorScheme: "dark",
    recordVideo: { dir: OUT, size: PHONE },
  });
  return context.newPage();
}

async function save(page, name) {
  const video = page.video();
  await page.context().close();
  renameSync(await video.path(), `${OUT}/${name}.webm`);
  console.log(`wrote ${name}.webm`);
}

const pause = (p, ms) => p.waitForTimeout(ms);

function outboxClaim(caseId) {
  for (let i = 0; i < 20; i++) {
    const raw = execFileSync(AWS, [
      "dynamodb", "scan", "--profile", "personal", "--region", "ap-south-1", "--table-name", REPORTS_TABLE,
      "--filter-expression", "case_id = :c AND begins_with(sk, :o)",
      "--expression-attribute-values", JSON.stringify({ ":c": { S: caseId }, ":o": { S: "OUTBOX#" } }),
      // Only the claim fields: the rest of the item holds Hindi text the CLI can't print on Windows.
      "--query", "Items[?claim].claim.M", "--output", "json",
    ]).toString();
    const offer = JSON.parse(raw)[0];
    if (offer) return { rid: offer.responder_id.S, code: offer.code.S };
    execFileSync("powershell.exe", ["-NoProfile", "-Command", "Start-Sleep -Seconds 2"]);
  }
  throw new Error(`no offer appeared for ${caseId}`);
}

// 1. A passer-by reports in Hindi, switches to English, sends with a photo, and watches the status.
const reporter = await phone("hi", OLD_DELHI_GATE);
await reporter.goto(SITE, { waitUntil: "load" });
await pause(reporter, 3500);
await reporter.getByRole("button", { name: "EN" }).click();
await pause(reporter, 1500);
await reporter.getByRole("button", { name: "One more" }).click();
await pause(reporter, 600);
await reporter.getByRole("button", { name: "No blanket" }).click();
await pause(reporter, 600);
await reporter.getByPlaceholder(/Hanuman/).fill("Outside gate 1, near the auto stand");
await pause(reporter, 500);
await reporter.locator('input[type="file"]').setInputFiles(resolve("video/capture/spot.jpg"));
await pause(reporter, 2500);
const sent = reporter.waitForResponse((r) => r.url().endsWith("/reports") && r.request().method() === "POST");
await reporter.getByRole("button", { name: /Send their location/ }).click();
const report = await (await sent).json();
caseIds.push(report.case_id);
console.log("case", report.case_id);
await pause(reporter, 6000);

// 2. The caretaker opens the one-time link, takes the case, sees the blurred photo and closes it.
const { rid, code } = outboxClaim(report.case_id);
const responder = await phone("en");
await responder.goto(`${SITE}/case/${report.case_id}#r=${encodeURIComponent(rid)}&c=${code}`, { waitUntil: "load" });
await pause(responder, 7000);
await responder.getByRole("button", { name: /I'll go/ }).click();
await pause(responder, 4000);
const thumb = responder.getByRole("button", { name: /photo/i }).first();
if (await thumb.count()) {
  await thumb.click();
  await pause(responder, 3000);
  await responder.keyboard.press("Escape");
  await pause(responder, 1000);
}
await responder.getByRole("button", { name: "Taken to a shelter" }).click();
await pause(responder, 800);
await responder.getByRole("button", { name: "Close case" }).click();
await pause(responder, 3500);
await save(responder, "responder");

// The reporter's page polls every 20 s; keep recording until the update arrives.
await pause(reporter, 24000);
await save(reporter, "report");

// 3. Someone not responding: Call 112 comes first.
const danger = await phone("hi", KASHMERE_GATE);
await danger.goto(SITE, { waitUntil: "load" });
await pause(danger, 3500);
await danger.getByRole("button", { name: "जवाब नहीं दे रहे" }).click();
await pause(danger, 2000);
const sent2 = danger.waitForResponse((r) => r.url().endsWith("/reports") && r.request().method() === "POST");
await danger.getByRole("button", { name: /उनकी जगह भेजें/ }).click();
caseIds.push((await (await sent2).json()).case_id);
await pause(danger, 5000);
await save(danger, "danger");

// 4. The control room, on the app's sample data (the real map has only these test reports).
{
  const context = await browser.newContext({
    viewport: DESKTOP,
    deviceScaleFactor: 1,
    locale: "en-IN",
    colorScheme: "dark",
    recordVideo: { dir: OUT, size: DESKTOP },
  });
  const p = await context.newPage();
  await p.goto(`${CONSOLE}/console?demo`, { waitUntil: "load" });
  await pause(p, 9000);
  const firstCase = p.locator(".c-rail button, .c-rail [role=button], .c-rail li").first();
  if (await firstCase.count()) await firstCase.click();
  await pause(p, 4000);
  await p.goto(`${CONSOLE}/console/outbox?demo`, { waitUntil: "load" });
  await pause(p, 4000);
  await p.goto(`${CONSOLE}/console/volunteers?demo`, { waitUntil: "load" });
  await pause(p, 4000);
  await save(p, "console");
}

await browser.close();
writeFileSync(`${OUT}/cases.json`, JSON.stringify(caseIds));
console.log("cases to clean up:", caseIds.join(" "));
