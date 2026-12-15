import { expect, test } from "@playwright/test";
import { continueWithEmail, latestSignInLink, loadScenario, newPage } from "./sim";

const origin = { Origin: "http://localhost:3000" };
test("posting signup creates only new accounts and existing emails always need verification", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const visitor = await newPage(browser);
  const sentBeforeSignup = (await (await visitor.request.get("/api/sim/outbox")).json()).length;
  const email = "new-posting-seller@example.test";
  const input = { email, next: "/post/several" };
  expect((await visitor.request.post("/api/auth/signup-post", { data: input })).status()).toBe(403);
  expect((await visitor.request.post("/api/auth/signup-post", { headers: { Origin: "https://other.example" }, data: input })).status()).toBe(403);
  expect((await visitor.request.post("/api/auth/signup-post", { headers: origin, data: { ...input, next: "/admin" } })).status()).toBe(400);
  expect((await visitor.request.post("/api/auth/signup-post", { headers: origin, data: { ...input, email: "not-an-email" } })).status()).toBe(400);
  const created = await visitor.request.post("/api/auth/signup-post", { headers: origin, data: input });
  expect(created.status()).toBe(201);
  const first = await created.json();
  expect(first.next).toBe("/post/several");
  expect((await visitor.context().cookies()).some(cookie => cookie.name === "session")).toBe(true);
  expect(await (await visitor.request.get("/api/sim/outbox")).json()).toHaveLength(sentBeforeSignup);
  const checked = await visitor.request.post("/api/auth/check-email", { data: { email } });
  expect(await checked.json()).toMatchObject({ exists: true, hasPassword: false });

  await visitor.request.post("/api/auth/logout");
  const repeat = await visitor.request.post("/api/auth/signup-post", { headers: origin, data: input });
  expect(repeat.status()).toBe(409);
  expect((await repeat.json()).code).toBe("ACCOUNT_EXISTS");
  expect((await visitor.context().cookies()).some(cookie => cookie.name === "session")).toBe(false);
  expect((await visitor.request.post("/api/ads", { data: {} })).status()).toBe(401);
  await visitor.goto("/login?next=/post/several");
  await continueWithEmail(visitor, email);
  await expect(visitor.getByRole("heading", { name: "Check your email", exact: true })).toBeVisible();
  const response = visitor.waitForResponse(response => response.url().endsWith("/api/auth/email-link/verify"));
  await visitor.goto(await latestSignInLink(visitor.request, email));
  expect((await (await response).json()).id).toBe(first.id);
  await expect(visitor).toHaveURL(/\/post\/several$/);
});

test("simultaneous new seller signups cannot create or sign in the same email twice", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const a = await newPage(browser), b = await newPage(browser);
  const input = { email: "simultaneous-seller@example.test", next: "/post" };
  const results = await Promise.all([a.request, b.request].map(client => client.post("/api/auth/signup-post", { headers: origin, data: input })));
  expect(results.map(result => result.status()).sort()).toEqual([201, 409]);
  const cookies = await Promise.all([a, b].map(async page => (await page.context().cookies()).some(cookie => cookie.name === "session")));
  expect(cookies.filter(Boolean)).toHaveLength(1);
});
