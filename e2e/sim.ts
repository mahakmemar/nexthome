import { expect, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import { pngPhoto } from "./images";

// Helpers for driving simulate mode from tests (see src/app/api/sim/*).

export type Persona = "poster" | "buyer" | "buyer2" | "flaky";
export type Scenario = "empty" | "booked-ads" | "buyer-at-limit" | "flaky-buyer" | "seller-and-buyer" | "admin-dashboard";

const HOUR = 60 * 60 * 1000;
export const hours = (n: number) => n * HOUR;

async function post(request: APIRequestContext, path: string, data: object) {
  const res = await request.post(path, { data });
  expect(res.ok(), `${path} -> ${res.status()} ${await res.text()}`).toBeTruthy();
  return res.json();
}

/** Wipe the simulate database, load a scenario and freeze the clock at Sat 5 Dec 2026 09:00. */
export async function loadScenario(request: APIRequestContext, name: Scenario) {
  return (await post(request, "/api/sim/scenario", { name })) as {
    users: Record<Persona, string>;
    ads: Record<string, string>;
  };
}

/** Jump the clock to a local time, e.g. "2026-12-05T12:00". Scheduled jobs then run unless told not to. */
export async function setClock(request: APIRequestContext, to: string, runJobs = true) {
  return post(request, "/api/sim/clock", { set: to, runJobs });
}

export async function setRules(request: APIRequestContext, rules: Record<string, number>) {
  return post(request, "/api/sim/rules", rules);
}

export const BASE_URL = "http://localhost:3000";

/** A separate browser (own cookies) logged in as a persona, on the same screen size as the test. */
export async function pageAs(browser: Browser, persona: Persona, viewport?: { width: number; height: number } | null): Promise<Page> {
  const page = await newPage(browser, viewport);
  await post(page.request, "/api/sim/login-as", { persona });
  return page;
}

/** A separate browser that is not logged in. */
export async function newPage(browser: Browser, viewport?: { width: number; height: number } | null): Promise<Page> {
  const context = await browser.newContext({ baseURL: BASE_URL, ...(viewport ? { viewport } : {}) });
  return context.newPage();
}

/** Every scenario's people can also log in normally with this password. */
export const SIM_PASSWORD = "simulate123";
export const EMAILS = {
  poster: "poster@sim.test",
  buyer: "buyer@sim.test",
  buyer2: "buyer2@sim.test",
  flaky: "flaky@sim.test",
} as const;

/** Posts an ad through the app as whoever `page` is logged in as, and returns its id. */
export async function postAd(page: Page, ad: { title: string; timeSlots: string[]; price?: number }) {
  const upload = await page.request.post("/api/uploads", {
    multipart: { file: { name: "photo.png", mimeType: "image/png", buffer: await pngPhoto() } },
  });
  expect(upload.ok(), await upload.text()).toBeTruthy();
  const { url } = await upload.json();
  const res = await page.request.post("/api/ads", {
    data: {
      title: ad.title, description: "Posted by a test.", category: "GIVE_AWAY", subCategory: "Furniture",
      size: "M", photos: [url], address: "800 Robson Street, V6Z 3B7 Vancouver", latitude: 49.2827,
      longitude: -123.1207, timeSlots: ad.timeSlots, price: ad.price ?? 0,
    },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  return (await res.json()).id as string;
}

// New pickup accounts continue immediately; other new accounts verify an emailed code.

/** Types the email on the log in / sign up screen and presses Continue. */
export async function continueWithEmail(page: Page, email: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Continue" }).click();
}

/** Creates a new account from the log in / sign up screen. */
export async function signUp(page: Page, email: string) {
  await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
  const next = new URL(page.url()).searchParams.get("next");
  const pickup = next && /^\/ads\/[^/?]+\?/.test(next) && new URL(next, BASE_URL).searchParams.has("slot");
  await continueWithEmail(page, email);
  if (pickup) {
    await page.waitForURL(url => url.pathname === new URL(next, BASE_URL).pathname);
    return;
  }
  await expect(page.getByRole("heading", { name: "Check your email", exact: true })).toBeVisible();
  const mails: { to: string; subject: string; text: string }[] = await (await page.request.get("/api/sim/outbox")).json();
  const mail = [...mails].reverse().find(mail => mail.to === email.toLowerCase() && mail.subject === "Your SwapCommunity sign-in code");
  const code = mail?.text.match(/code is (\d{6})\./)?.[1];
  expect(code).toBeTruthy();
  await page.getByLabel("Verification code", { exact: true }).fill(code!);
  await page.getByRole("button", { name: "Verify and continue", exact: true }).click();
}

/** Logs in to an existing account from the log in / sign up screen. */
export async function logIn(page: Page, email: string, password: string) {
  await continueWithEmail(page, email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
}

/** Open the offered day before interacting with a pickup time. */
export async function showPickupTime(page: Page, label: string) {
  const option = page.getByRole("radio", { name: label, exact: true, includeHidden: true });
  await option.waitFor({ state: "attached" });
  const day = option.locator("xpath=ancestor::details[@data-pickup-day][1]");
  if (await day.count() && await day.getAttribute("open") === null) await day.locator("summary").click();
  return option;
}
export async function choosePickupTime(page: Page, label: string) {
  await (await showPickupTime(page, label)).click();
}
