import { expect, test, type Page } from "@playwright/test";
import { choosePickupTime, loadScenario, newPage, pageAs, postAd, signUp } from "./sim";
import { pngPhoto } from "./images";

// The two main journeys, start to finish, the way a person would use the app.
// The simulated clock is frozen at Sat 5 Dec 2026, 09:00.

const cont = (page: Page) => page.getByRole("button", { name: "CONTINUE" }).click();

test("seller: can't publish without an account, picks at most 30 times, signs up and publishes @desktop", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const seller = await newPage(browser); // nobody is logged in

  // Opens the app and presses the posting action.
  await seller.goto("/");
  await seller.getByRole("link", { name: /Post (?:an (?:item|ad)|advertisement)/ }).first().click();
  await expect(seller).toHaveURL(/\/post$/);

  // Photo, then address, then name and description.
  await seller.locator('input[type="file"]').first().setInputFiles({ name: "sofa.png", mimeType: "image/png", buffer: await pngPhoto() });
  await expect(seller.getByRole("img", { name: "Photo 1" })).toBeVisible();
  await cont(seller);
  await seller.getByRole("combobox").fill("800 Robson");
  await seller.getByRole("option", { name: /800 Robson Street/ }).click();
  await cont(seller);
  await expect(seller.getByTestId("suggestion-status")).toContainText("Suggested from your photo");
  await seller.getByPlaceholder(/E\.g\. cardboards/).fill("Journey sofa");
  await seller.getByPlaceholder(/Add important information/).fill("Comfortable two-seater.");
  await seller.getByRole("button", { name: "M", exact: true }).click();
  await cont(seller);

  // Thirty consecutive two-hour choices across four dates, then the limit blocks new times.
  const dates = seller.getByRole("group", { name: "Pick a date" }).getByRole("button");
  let selectedCount = 0;
  for (const day of [1, 2, 3, 4]) {
    await dates.nth(day).click();
    for (let hour = 7; hour <= 21 && selectedCount < 30; hour += 2) {
      selectedCount++;
      await seller.getByRole("button", { name: `${String(hour).padStart(2, "0")}:00–${String(hour + 2).padStart(2, "0")}:00`, exact: true }).click();
    }
  }
  await expect(seller.getByText("30/30 selected")).toBeVisible();
  await expect(seller.getByText("You've reached the limit. Remove a time to pick a different one.")).toBeVisible();
  await dates.nth(5).click();
  await expect(seller.getByRole("button", { name: "19:00–21:00", exact: true })).toBeDisabled();
  await expect(seller.getByRole("button", { name: "21:00–23:00", exact: true })).toBeDisabled();
  await cont(seller);

  await expect(seller.getByRole("heading", { name: "My price", exact: true })).toBeVisible();
  await expect(seller.getByLabel("Amount (CAD)", { exact: true })).toHaveValue("0"); // free unless they change it
  await cont(seller);

  // At the last step, publishing and saving stay disabled until the seller signs in.
  await seller.getByRole("checkbox", { name: /I confirm that what is being picked up/ }).check();
  await expect(seller.getByRole("button", { name: "PUBLISH AD", exact: true })).toBeDisabled();
  await expect(seller.getByRole("button", { name: "Save for later", exact: true })).toBeDisabled();
  const prompt = seller.getByTestId("posting-sign-in-notice");
  await expect(prompt.getByRole("link", { name: "Log in or sign up" })).toBeVisible();
  const listed: { title: string }[] = await (await request.get("/api/ads")).json();
  expect(listed.map((ad) => ad.title)).not.toContain("Journey sofa");

  // One screen for both: a new email signs up, and they land back on the finished ad. Nothing is lost.
  await prompt.getByRole("link", { name: "Log in or sign up" }).click();
  await seller.waitForLoadState("networkidle");
  await signUp(seller, "seller.journey@sim.test");
  await expect(seller.getByText("30 options: ")).toBeVisible();
  await seller.getByRole("checkbox", { name: /I confirm that what is being picked up/ }).check();
  await seller.getByRole("button", { name: "PUBLISH AD" }).click();
  await expect(seller.getByRole("heading", { name: "Journey sofa" })).toBeVisible();

  // They are logged in, the ad is theirs, and everyone can see it.
  await seller.goto("/account");
  await expect(seller.getByRole("heading", { name: "seller.journey" })).toBeVisible();
  await seller.goto("/my-ads");
  await expect(seller.getByRole("link", { name: /^Journey sofa Posted by/ })).toBeVisible();
  const published: { title: string }[] = await (await request.get("/api/ads")).json();
  expect(published.map((ad) => ad.title)).toContain("Journey sofa");
});

test("buyer: browses all ads without an account, and is asked to log in or sign up when picking one up @desktop", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const poster = await pageAs(browser, "poster");
  const adId = await postAd(poster, { title: "Journey bookshelf", timeSlots: ["2026-12-05@14-16", "2026-12-05@16-18"] });

  const buyer = await newPage(browser); // nobody is logged in

  // Looks at all the ads and opens one, no login needed.
  await buyer.goto("/");
  await buyer.getByRole("link", { name: "Ads", exact: true }).click();
  await expect(buyer.getByRole("heading", { name: "All ads", exact: true })).toBeVisible();
  await buyer.getByRole("link", { name: /Journey bookshelf/ }).click();
  await expect(buyer).toHaveURL(new RegExp(`/ads/${adId}$`));
  await expect(buyer.getByRole("heading", { name: "Journey bookshelf" })).toBeVisible();

  // Chooses a time and tries to pick it up: asked to log in or sign up.
  await choosePickupTime(buyer, "16:00–18:00");
  await buyer.getByRole("button", { name: "PICK UP" }).click();
  const prompt = buyer.getByRole("alert").filter({ hasText: "Log in or sign up to pick this up" });
  await expect(prompt.getByRole("link", { name: "Log in or sign up" })).toBeVisible();
  // Nothing was booked.
  expect((await (await request.get(`/api/ads/${adId}`)).json()).status).toBe("ACTIVE");

  // Signs up, comes back to the same ad and time, and picks it up.
  await prompt.getByRole("link", { name: "Log in or sign up" }).click();
  await buyer.waitForLoadState("networkidle");
  await signUp(buyer, "buyer.journey@sim.test");
  await expect(buyer).toHaveURL(new RegExp(`/ads/${adId}`));
  await expect(buyer.getByRole("radio", { name: "16:00–18:00" })).toBeChecked();
  await buyer.getByRole("button", { name: "PICK UP" }).click();
  await expect(buyer.getByText(/You have booked .*16:00–18:00 to pick up this item\./)).toBeVisible();

  // The seller sees who booked it.
  await poster.goto(`/ads/${adId}`);
  await expect(poster.getByTestId("booking-status")).toContainText("buyer.journey has booked this for Today 16:00–18:00.");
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
  await expect(visitor.getByRole("link", { name: "Log in or sign up" }).first()).toBeVisible();
});
