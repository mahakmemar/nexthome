import { expect, test } from "@playwright/test";
import { loadScenario, pageAs, setClock } from "./sim";

test("Home shows available and booked ads, plus a buyer's own bookings @desktop", async ({ page, browser, request }, testInfo) => {
  await loadScenario(request, "booked-ads");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Ads in your area", exact: true })).toBeVisible();
  await expect(page.getByText("Free desk (open to book)")).toBeVisible();
  // Nobody is logged in, so the way in is shown right under the name.
  const links = page.getByTestId("home-auth-links");
  await expect(links.getByRole("link", { name: "Log in or sign up" })).toHaveAttribute("href", "/login");
  // Reservations remain visible to everyone, clearly marked as booked.
  const reserved = page.getByRole("region", { name: "Ads in your area", exact: true }).getByRole("link", { name: /Free bookshelf \(dated slot\)/ });
  await expect(reserved).toBeVisible();
  await expect(reserved.getByTestId("booking-badge")).toHaveText("BOOKED");
  await expect(reserved.getByText("Booked · awaiting pick-up", { exact: true })).toBeVisible();
  await expect(page.getByRole("note")).toContainText("the booking is released automatically");

  const buyer = await pageAs(browser, "buyer", testInfo.project.use.viewport ?? null);
  await buyer.goto("/");
  await expect(buyer.getByText("Hello Bea Buyer")).toBeVisible();
  await expect(buyer.getByTestId("home-auth-links")).toHaveCount(0); // logged in: no login links
  await expect(buyer.getByText("Ads you have booked to pick up")).toBeVisible();
  await expect(buyer.getByRole("region", { name: "Ads you have booked to pick up", exact: true }).getByRole("link", { name: /Free bookshelf \(dated slot\)/ })).toBeVisible();
  // It is 09:00 and her bookshelf pick-up is 10:00-11:00, so she is also reminded.
  await expect(buyer.getByTestId("home-reminder")).toContainText("Your pick-up of “Free bookshelf (dated slot)” is Today 10:00–11:00.");
});

test("searching a place shows only ads near it", async ({ page, request }) => {
  await loadScenario(request, "booked-ads");
  const search = page.getByPlaceholder("Search your area or address");

  await page.goto("/");
  await search.fill("Victoria");
  await page.getByRole("button", { name: /Victoria/ }).first().click();
  await expect(page.getByText("No ads within 15 km of Victoria.")).toBeVisible();
  await expect(page.getByRole("note")).toHaveCount(0);

  await search.fill("Kitsilano");
  await page.getByRole("button", { name: /Kitsilano/ }).first().click();
  await expect(page.getByRole("heading", { name: "Ads near Kitsilano", exact: true })).toBeVisible();
  await expect(page.getByText("Free desk (open to book)")).toBeVisible();
  const reserved = page.getByRole("region", { name: "Ads near Kitsilano", exact: true }).getByRole("link", { name: /Free bookshelf \(dated slot\)/ });
  await expect(reserved.getByTestId("booking-badge")).toHaveText("BOOKED");
  await expect(reserved.locator("p").last()).toContainText("km away");
});

test("the Ads page shows available and booked items with an explanation @desktop", async ({ page, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  await page.goto("/ads");
  await expect(page.getByRole("heading", { name: "All ads", exact: true })).toBeVisible();
  await expect(page.getByText("Free desk (open to book)")).toBeVisible();
  const booked = page.getByRole("link", { name: /Free lamp \(Ben, tomorrow 10:00\)/ });
  await expect(booked).toBeVisible();
  await expect(booked.getByTestId("booking-badge")).toHaveText("BOOKED");
  await expect(booked.getByText("Booked · awaiting pick-up", { exact: true })).toBeVisible();
  await expect(page.getByRole("note")).toContainText("the booking is released automatically");

  await booked.click();
  await expect(page.getByTestId("booking-status")).toContainText("has booked this");
  await expect(page.getByRole("button", { name: "PICK UP", exact: true })).toHaveCount(0);

  await page.goto(`/ads/${ads.open}`);
  await expect(page.getByRole("heading", { name: "Free desk (open to book)" })).toBeVisible();
  await expect(page.getByText("Free", { exact: true })).toBeVisible();
  await expect(page.getByText("800 Robson St, Vancouver, BC")).toHaveCount(0);
  await expect(page.getByText("The exact address and access instructions are shared after you book a pick-up time.")).toBeVisible();
  await expect(page.getByText(/Give away · Furniture/i)).toHaveCount(0);
  await expect(page.getByRole("img").first()).toBeVisible();
});

test("Home separates picked-up ads while Home and Ads release overdue bookings", async ({ page, browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  const seller = await pageAs(browser, "poster");
  expect((await seller.request.post(`/api/ads/${ads.monday}/complete`)).status()).toBe(200);
  await setClock(request, "2026-12-05T11:00", false);
  for (const path of ["/", "/ads"]) {
    await page.goto(path);
    const released = page.getByRole("link", { name: /Free bookshelf \(dated slot\)/ });
    await expect(released).toBeVisible();
    await expect(released.getByTestId("booking-badge")).toHaveCount(0);
    await expect(released.getByText("Booked · awaiting pick-up", { exact: true })).toHaveCount(0);
    if (path === "/") {
      const pickedUp = page.getByRole("region", { name: "Already picked up", exact: true }).getByRole("link", { name: /Free chair \(Ben, Monday 10:00\)/ });
      await expect(pickedUp).toBeVisible();
      await expect(pickedUp.getByTestId("picked-up-badge")).toHaveText("Picked up");
      await expect(page.getByRole("region", { name: "Ads in your area", exact: true }).getByRole("link", { name: /Free chair \(Ben, Monday 10:00\)/ })).toHaveCount(0);
    } else {
      await expect(page.getByRole("link", { name: /Free chair \(Ben, Monday 10:00\)/ })).toHaveCount(0);
    }
  }
  expect((await (await request.get(`/api/ads/${ads.dated}`)).json()).status).toBe("ACTIVE");
  await page.goto("/?lat=48.4284&lon=-123.3656&place=Victoria");
  const pickedUpSection = page.getByRole("region", { name: "Already picked up", exact: true });
  await expect(pickedUpSection.getByRole("link")).toHaveCount(0);
  await expect(pickedUpSection).toContainText("No completed pickups near Victoria yet.");
});

test("the empty Ads page has no booked-ad notice", async ({ page, request }) => {
  await loadScenario(request, "empty");
  await page.goto("/ads");
  await expect(page.getByText("No ads right now.", { exact: true })).toBeVisible();
  await expect(page.getByRole("note")).toHaveCount(0);
});
