import { expect, test, type APIRequestContext } from "@playwright/test";
import { choosePickupTime, loadScenario, newPage, setClock, signUp } from "./sim";

async function latestCode(request: APIRequestContext, email: string) {
  const mails: { to: string; subject: string; text: string }[] = await (await request.get("/api/sim/outbox")).json();
  const mail = [...mails].reverse().find(mail => mail.to === email && mail.subject === "Your SwapCommunity sign-in code");
  expect(mail).toBeTruthy();
  return mail!.text.match(/code is (\d{6})\./)![1];
}

test.beforeEach(async ({ request }) => { await loadScenario(request, "booked-ads"); });

test("a new pickup visitor signs up with email, confirms the selected time, and needs no password @desktop", async ({ page, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  await page.goto(`/ads/${ads.open}`);
  await choosePickupTime(page, "14:00–15:00");
  await page.getByRole("button", { name: "PICK UP", exact: true }).click();
  await page.getByRole("link", { name: "Log in or sign up", exact: true }).click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveCount(0);
  const before = (await (await request.get("/api/sim/outbox")).json()).filter((mail: { to: string }) => mail.to === "passwordless.buyer@sim.test").length;
  await signUp(page, "passwordless.buyer@sim.test");
  await expect(page.getByLabel("Verification code", { exact: true })).toHaveCount(0);
  expect((await (await request.get("/api/sim/outbox")).json()).filter((mail: { to: string }) => mail.to === "passwordless.buyer@sim.test")).toHaveLength(before);
  await expect(page).toHaveURL(new RegExp(`/ads/${ads.open}`));
  await expect(page.getByRole("radio", { name: "14:00–15:00", exact: true })).toBeChecked();
  await page.getByRole("button", { name: "PICK UP", exact: true }).click();
  await expect(page.getByText("You have booked Today 14:00–15:00 to pick up this item.", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "No password needed", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Set a password", exact: true })).toHaveCount(0);
  await expect(page.getByText("Next time, enter your email and we'll send you a verification link to sign in.", { exact: true })).toBeVisible();

});

test("a code requires its requesting browser, works once and preserves the same returning account", async ({ browser, request }) => {
  const email = "returning.code@sim.test";
  const sent = await request.post("/api/auth/email-code", { data: { email } });
  expect(sent.status()).toBe(200);
  expect(await sent.json()).toEqual({ ok: true });
  const code = await latestCode(request, email);
  const visitor = await newPage(browser);
  expect((await visitor.request.post("/api/auth/email-code/verify", { data: { code } })).status()).toBe(400);
  const cookie = sent.headers()["set-cookie"].split(";")[0];
  const verified = await request.post("/api/auth/email-code/verify", { data: { code } });
  expect(verified.status()).toBe(200);
  const user = await verified.json();
  expect((await request.post("/api/auth/email-code/verify", { data: { code }, headers: { Cookie: cookie } })).status()).toBe(400);
  await request.post("/api/auth/logout");
  await setClock(request, "2026-12-05T09:02");
  expect((await request.post("/api/auth/email-code", { data: { email } })).status()).toBe(200);
  const returning = await request.post("/api/auth/email-code/verify", { data: { code: await latestCode(request, email) } });
  expect(returning.status()).toBe(200);
  expect((await returning.json()).id).toBe(user.id);
});

test("expired codes, replaced challenges and cross-site requests cannot sign in", async ({ request }) => {
  const email = "resend.code@sim.test";
  expect((await request.post("/api/auth/email-code", { data: { email }, headers: { Origin: "https://evil.example" } })).status()).toBe(403);
  const first = await request.post("/api/auth/email-code", { data: { email } });
  expect(first.status()).toBe(200);
  const firstCookie = first.headers()["set-cookie"].split(";")[0];
  const firstCode = await latestCode(request, email);
  expect((await request.post("/api/auth/email-code", { data: { email } })).status()).toBe(429);
  await setClock(request, "2026-12-05T09:02");
  expect((await request.post("/api/auth/email-code", { data: { email } })).status()).toBe(200);
  expect((await request.post("/api/auth/email-code/verify", { data: { code: firstCode }, headers: { Cookie: firstCookie } })).status()).toBe(400);
  const replacement = await latestCode(request, email);
  expect((await request.post("/api/auth/email-code/verify", { data: { code: replacement }, headers: { Origin: "https://evil.example" } })).status()).toBe(403);
  await setClock(request, "2026-12-05T09:13");
  expect((await request.post("/api/auth/email-code/verify", { data: { code: replacement } })).status()).toBe(400);
});
