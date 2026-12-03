import { expect, test, type Page } from "@playwright/test";
import { loadScenario, newPage, pageAs, postAd } from "./sim";
import { pngPhoto } from "./images";

// The two main journeys, start to finish, the way a person would use the app.
// The simulated clock is frozen at Sat 5 Dec 2026, 09:00.

const cont = (page: Page) => page.getByRole("button", { name: "CONTINUE" }).click();

async function signUp(page: Page, email: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByPlaceholder("At least 8 characters").fill("longenough1");
  await page.getByLabel("Repeat password").fill("longenough1");
  await page.getByRole("button", { name: "SIGN UP" }).click();
}

test("seller: can't publish without an account, picks at most 5 times, signs up and publishes @desktop", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const seller = await newPage(browser); // nobody is logged in

  // Opens the app and presses "Post an item".
  await seller.goto("/");
  await seller.getByRole("link", { name: "Post an item" }).first().click();
  await expect(seller).toHaveURL(/\/post$/);

  await seller.getByRole("button", { name: "Furniture" }).click();

  // At most 5 times for pick-up.
  for (const hour of ["14", "15", "16", "17", "18"]) {
    await seller.getByRole("button", { name: `${hour}:00–${Number(hour) + 1}:00` }).click();
  }
  await expect(seller.getByText("5/5 selected")).toBeVisible();
  await expect(seller.getByText("You've reached the limit. Remove a time to pick a different one.")).toBeVisible();
  await expect(seller.getByRole("button", { name: "19:00–20:00" })).toBeDisabled();
  await expect(seller.getByRole("button", { name: "20:00–21:00" })).toBeDisabled();
  await cont(seller);

  await seller.getByRole("combobox").fill("800 Robson");
  await seller.getByRole("option", { name: /800 Robson Street/ }).click();
  await cont(seller);
  await seller.getByRole("button", { name: "Outside" }).click();
  await cont(seller);
  await seller.getByPlaceholder(/E\.g\. cardboards/).fill("Journey sofa");
  await seller.getByPlaceholder(/Add important information/).fill("Comfortable two-seater.");
  await seller.getByRole("button", { name: "M", exact: true }).click();
  await cont(seller);
  await seller.locator('input[type="file"]').setInputFiles({ name: "sofa.png", mimeType: "image/png", buffer: await pngPhoto() });
  await expect(seller.getByRole("img", { name: "Photo 1" })).toBeVisible();
  await cont(seller);
  await seller.getByRole("button", { name: "OK, I UNDERSTAND" }).click();
  await seller.getByLabel(/Your price/).fill("0");
  await cont(seller);

  // At the last moment: not logged in, so publishing is refused and nothing is posted.
  await seller.getByRole("checkbox", { name: /I confirm that what is being picked up/ }).check();
  await seller.getByRole("button", { name: "PUBLISH AD" }).click();
  const prompt = seller.getByRole("alert").filter({ hasText: "Create an account or log in to publish your ad." });
  await expect(prompt.getByRole("link", { name: "Log in" })).toBeVisible();
  await expect(prompt.getByRole("link", { name: "Create an account" })).toBeVisible();
  const listed: { title: string }[] = await (await request.get("/api/ads")).json();
  expect(listed.map((ad) => ad.title)).not.toContain("Journey sofa");

  // Creates an account, comes back to the finished ad, and publishes.
  await prompt.getByRole("link", { name: "Create an account" }).click();
  await signUp(seller, "seller.journey@sim.test");
  await seller.getByRole("checkbox", { name: /I confirm that what is being picked up/ }).check();
  await seller.getByRole("button", { name: "PUBLISH AD" }).click();
  await expect(seller.getByRole("heading", { name: "Journey sofa" })).toBeVisible();

  // They are logged in, the ad is theirs, and everyone can see it.
  await seller.goto("/account");
  await expect(seller.getByRole("heading", { name: "seller.journey" })).toBeVisible();
  await seller.goto("/my-ads");
  await expect(seller.getByText("Journey sofa")).toBeVisible();
  const published: { title: string }[] = await (await request.get("/api/ads")).json();
  expect(published.map((ad) => ad.title)).toContain("Journey sofa");
});

test("buyer: browses all ads without an account, and is asked to log in or sign up when picking one up @desktop", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const poster = await pageAs(browser, "poster");
  const adId = await postAd(poster, { title: "Journey bookshelf", timeSlots: ["2026-12-05@14-15", "2026-12-05@16-17"] });

  const buyer = await newPage(browser); // nobody is logged in

  // Looks at all the ads and opens one, no login needed.
  await buyer.goto("/");
  await buyer.getByRole("link", { name: "Ads", exact: true }).click();
  await expect(buyer.getByRole("heading", { name: "All active ads" })).toBeVisible();
  await buyer.getByRole("link", { name: /Journey bookshelf/ }).click();
  await expect(buyer).toHaveURL(new RegExp(`/ads/${adId}$`));
  await expect(buyer.getByRole("heading", { name: "Journey bookshelf" })).toBeVisible();

  // Chooses a time and tries to pick it up: asked to log in or sign up.
  await buyer.getByRole("radio", { name: "16:00–17:00" }).click();
  await buyer.getByRole("button", { name: "PICK UP" }).click();
  const prompt = buyer.getByRole("alert").filter({ hasText: "Log in or sign up to pick this up" });
  await expect(prompt.getByRole("link", { name: "Log in" })).toBeVisible();
  await expect(prompt.getByRole("link", { name: "Sign up" })).toBeVisible();
  // Nothing was booked.
  expect((await (await request.get(`/api/ads/${adId}`)).json()).status).toBe("ACTIVE");

  // Signs up, comes back to the same ad and time, and picks it up.
  await prompt.getByRole("link", { name: "Sign up" }).click();
  await signUp(buyer, "buyer.journey@sim.test");
  await expect(buyer).toHaveURL(new RegExp(`/ads/${adId}`));
  await expect(buyer.getByRole("radio", { name: "16:00–17:00" })).toBeChecked();
  await buyer.getByRole("button", { name: "PICK UP" }).click();
  await expect(buyer.getByText(/You have booked .*16:00–17:00 to pick up this item\./)).toBeVisible();

  // The seller sees who booked it.
  await poster.goto(`/ads/${adId}`);
  await expect(poster.getByTestId("booking-status")).toContainText("buyer.journey has booked this for Today 16:00–17:00.");
});

test("a visitor without an account can look around but not use the account pages", async ({ browser, request }) => {
  await loadScenario(request, "booked-ads");
  const visitor = await newPage(browser);
  for (const path of ["/", "/ads"]) {
    await visitor.goto(path);
    await expect(visitor.getByRole("link", { name: /Free desk/ }).first()).toBeVisible();
  }
  await visitor.goto("/account");
  await expect(visitor.getByRole("heading", { name: "You're not logged in" })).toBeVisible();
  await visitor.goto("/my-ads");
  await expect(visitor.getByRole("link", { name: "Log in" }).first()).toBeVisible();
});
