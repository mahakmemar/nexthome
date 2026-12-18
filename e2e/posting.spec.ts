import { expect, test, type Page } from "@playwright/test";
import { BASE_URL, loadScenario, newPage, pageAs, setClock, signUp, continueWithEmail, latestSignInLink } from "./sim";
import { jpegWithGps, pngOver5MB, pngPhoto } from "./images";
import sharp from "sharp";

const cont = (page: Page) => page.getByRole("button", { name: "CONTINUE" }).click();

// The order of the steps: photo, address, name and description, pick-up times, price, publish.

export async function addPhoto(page: Page) {
  await page.goto("/post");
  await page.locator('input[type="file"]').first().setInputFiles({ name: "dresser.png", mimeType: "image/png", buffer: await pngPhoto() });
  await expect(page.getByRole("img", { name: "Photo 1" })).toBeVisible();
  await cont(page);
}

export async function fillAddress(page: Page) {
  await page.getByRole("combobox").fill("800 Robson");
  await page.getByRole("option", { name: /800 Robson Street/ }).click();
  await cont(page);
}

/** The name and description are suggested from the photo first, then the person changes them. */
export async function fillDetails(page: Page, title: string) {
  await expect(page.getByTestId("suggestion-status")).toContainText("Suggested from your photo");
  await page.getByPlaceholder(/E\.g\. cardboards/).fill(title);
  await page.getByPlaceholder(/Add important information/).fill("Two drawers, about 20 kg.");
  await page.getByRole("button", { name: "M", exact: true }).click();
  await cont(page);
}

/** Photo, address, details and the kind of item: everything before the pick-up times. */
export async function goToTimes(page: Page, title = "Chair") {
  await addPhoto(page);
  await fillAddress(page);
  await fillDetails(page, title);
}

/** Walks the whole wizard. Stops before publishing. */
async function fillWizard(page: Page, title: string) {
  await goToTimes(page, title);

  await page.getByRole("button", { name: "14:00–16:00" }).click();
  await page.getByRole("button", { name: "16:00–18:00" }).click();
  await expect(page.getByText("Your times")).toBeVisible();
  await cont(page);

  await expect(page.getByRole("heading", { name: "My price", exact: true })).toBeVisible();
  await page.getByLabel("Amount (CAD)", { exact: true }).fill("40");
  await cont(page);
}

test("posting an ad through the streamlined flow puts it on Home and in My ads @desktop", async ({ browser, request }, testInfo) => {
  await loadScenario(request, "empty");
  const viewport = testInfo.project.use.viewport ?? null;
  const poster = await pageAs(browser, "poster", viewport);

  await fillWizard(poster, "Oak dresser");
  await expect(poster.getByText("800 Robson Street").first()).toBeVisible();
  await poster.getByRole("button", { name: "Save for later", exact: true }).click();
  await expect(poster.getByRole("status")).toContainText("This ad is saved for later. You can find it in My ads.");
  // Publishing needs the poster to confirm what is being picked up.
  const publish = poster.getByRole("button", { name: "PUBLISH AD" });
  await expect(publish).toBeDisabled();
  await poster.getByRole("checkbox", { name: /I confirm that what is being picked up/ }).check();
  await publish.click();

  await poster.waitForURL(/\/ads\//);
  expect(await poster.evaluate(() => localStorage.getItem("swapcommunity-saved-post-draft"))).toBeNull();
  await expect(poster.getByRole("heading", { name: "Oak dresser" })).toBeVisible();
  await expect(poster.getByText("CAD 40")).toBeVisible();

  await poster.goto("/");
  await expect(poster.getByText("Oak dresser")).toBeVisible();
  await poster.goto("/my-ads");
  await expect(poster.getByRole("region", { name: /Posted by you/ }).or(poster.locator("section").first())).toContainText("Oak dresser");

  // It belongs to the logged-in poster, not to another account.
  const buyer = await pageAs(browser, "buyer", viewport);
  await buyer.goto("/my-ads");
  await expect(buyer.getByText("You haven't posted any ads yet.")).toBeVisible();
});

test("save for later stays on Publish, survives closing the tab, and can be resumed or discarded from My ads @desktop", async ({ browser, request }, testInfo) => {
  await loadScenario(request, "empty");
  const visitor = await pageAs(browser, "poster", testInfo.project.use.viewport ?? null);
  await fillWizard(visitor, "Saved dresser");
  const publish = visitor.getByRole("button", { name: "PUBLISH AD", exact: true });
  const save = visitor.getByRole("button", { name: "Save for later", exact: true });
  const discard = visitor.getByRole("button", { name: "Discard ad", exact: true });
  await expect(publish).toBeDisabled();
  await expect(save).toBeEnabled();
  await expect(discard).toBeEnabled();
  const [publishBox, saveBox, discardBox] = await Promise.all([publish.boundingBox(), save.boundingBox(), discard.boundingBox()]);
  expect(Math.abs(saveBox!.y - discardBox!.y)).toBeLessThan(2);
  expect(saveBox!.y).toBeGreaterThan(publishBox!.y);
  expect(saveBox!.width).toBeLessThan(publishBox!.width);
  expect(saveBox!.height).toBeLessThan(publishBox!.height);
  const bottomNavigation = visitor.locator('nav[aria-label="Main"]').last();
  if (await bottomNavigation.isVisible()) {
    const navBox = await bottomNavigation.boundingBox();
    expect(discardBox!.y + discardBox!.height).toBeLessThanOrEqual(navBox!.y);
  }
  await save.click();
  await expect(visitor).toHaveURL(`${BASE_URL}/post`);
  await expect(visitor.getByRole("status")).toContainText("This ad is saved for later. You can find it in My ads.");
  expect((await (await request.get("/api/ads")).json())).toHaveLength(0);
  await visitor.getByRole("link", { name: "My ads", exact: true }).first().click();
  await expect(visitor.getByRole("region", { name: "Saved for later", exact: true })).toContainText("Saved dresser");
  await visitor.getByRole("link", { name: "Resume draft", exact: true }).click();

  const context = visitor.context();
  await visitor.close();
  const returning = await context.newPage();
  await returning.goto(`${BASE_URL}/my-ads`);
  const section = returning.getByRole("region", { name: "Saved for later", exact: true });
  await expect(section).toContainText("Saved dresser");
  await section.getByRole("link", { name: "Resume draft", exact: true }).click();
  await expect(returning.getByRole("heading", { name: "Publish ad", exact: true })).toBeVisible();
  await expect(returning.getByText("CAD 40", { exact: true })).toBeVisible();
  await expect(returning.getByText("800 Robson Street, Vancouver", { exact: true })).toBeVisible();
  await expect(returning.getByText("2 options:", { exact: false })).toBeVisible();
  await returning.getByRole("button", { name: "Discard ad", exact: true }).click();
  await expect(returning).toHaveURL(`${BASE_URL}/`);
  expect(await returning.evaluate(() => localStorage.getItem("swapcommunity-saved-post-draft"))).toBeNull();
  expect(await returning.evaluate(() => sessionStorage.getItem("swapcommunity-post-draft"))).toBeNull();
  await returning.goto(`${BASE_URL}/my-ads`);
  await expect(returning.getByRole("region", { name: "Saved for later", exact: true })).toHaveCount(0);
  await returning.goto(`${BASE_URL}/post`);
  await expect(returning.getByRole("heading", { name: "Add photos", exact: true })).toBeVisible();
});

test("a browser storage failure does not claim the draft was saved or take the seller away", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const visitor = await pageAs(browser, "poster");
  await fillWizard(visitor, "Storage test dresser");
  await visitor.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "swapcommunity-saved-post-draft") throw new DOMException("Storage full", "QuotaExceededError");
      return original.call(this, key, value);
    };
  });
  await visitor.getByRole("button", { name: "Save for later", exact: true }).click();
  await expect(visitor).toHaveURL(`${BASE_URL}/post`);
  await expect(visitor.getByTestId("publish-error")).toContainText("We couldn't save your draft on this browser. Your ad is still here.");
  await expect(visitor.getByRole("status")).toHaveCount(0);
  expect(await visitor.evaluate(() => localStorage.getItem("swapcommunity-saved-post-draft"))).toBeNull();
  expect(await visitor.evaluate(() => JSON.parse(sessionStorage.getItem("swapcommunity-post-draft")!).data.title)).toBe("Storage test dresser");
});

test("time slot rules: past hours, no flexible options, the 30-slot limit and the 14-day window @desktop", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  await setClock(request, "2026-12-05T20:30");
  const poster = await pageAs(browser, "poster");
  await goToTimes(poster);

  // 20:30: earlier hours today are over, 21:00 is still open.
  await expect(poster.getByRole("button", { name: "18:00–20:00" })).toBeDisabled();
  await expect(poster.getByRole("button", { name: "21:00–23:00" })).toBeEnabled();

  // 14 days to choose from, today included.
  await expect(poster.getByRole("group", { name: "Pick a date" }).getByRole("button")).toHaveCount(14);

  // Every ad needs a real time: there is no "As soon as possible" or "Anytime" any more.
  await expect(poster.getByRole("button", { name: "As soon as possible" })).toHaveCount(0);
  await expect(poster.getByRole("button", { name: "Anytime" })).toHaveCount(0);
  await expect(poster.getByRole("button", { name: "CONTINUE" })).toBeDisabled();
  await poster.getByRole("button", { name: "21:00–23:00" }).click();
  await expect(poster.getByRole("button", { name: "CONTINUE" })).toBeEnabled();
  await poster.getByRole("button", { name: "21:00–23:00", exact: true }).click(); // pick it again to remove it

  // Up to thirty dated slots, with further choices disabled only at thirty.
  const dates = poster.getByRole("group", { name: "Pick a date" }).getByRole("button");
  await dates.nth(1).click();
  for (const hour of ["07", "08", "09", "10", "11"]) {
    await poster.getByRole("button", { name: `${hour}:00–${String(Number(hour) + 2).padStart(2, "0")}:00` }).click();
  }
  await expect(poster.getByText("5/30 selected")).toBeVisible();
  await expect(poster.getByRole("button", { name: "12:00–14:00" })).toBeEnabled();
  for (const hour of ["12", "13", "14", "15", "16"]) {
    await poster.getByRole("button", { name: `${hour}:00–${Number(hour) + 2}:00` }).click();
  }
  await expect(poster.getByText("10/30 selected")).toBeVisible();
  await expect(poster.getByRole("button", { name: "17:00–19:00" })).toBeEnabled();
  for (let hour = 17; hour <= 21; hour++) {
    await poster.getByRole("button", { name: `${hour}:00–${hour + 2}:00`, exact: true }).click();
  }
  await dates.nth(2).click();
  for (let hour = 7; hour <= 21; hour++) {
    await poster.getByRole("button", { name: `${String(hour).padStart(2, "0")}:00–${String(hour + 2).padStart(2, "0")}:00`, exact: true }).click();
  }
  await expect(poster.getByText("30/30 selected")).toBeVisible();
  await expect(poster.getByText("You've reached the limit. Remove a time to pick a different one.")).toBeVisible();
  await dates.nth(3).click();
  await expect(poster.getByRole("button", { name: "17:00–19:00", exact: true })).toBeDisabled();
  await poster.getByRole("group", { name: "Selected pick-up times", exact: true }).getByRole("button").first().click();
  await expect(poster.getByText("29/30 selected")).toBeVisible();
  await poster.getByRole("button", { name: "17:00–19:00", exact: true }).click();
  await expect(poster.getByText("30/30 selected")).toBeVisible();
});

test("photos: wrong type, too big and more than 15 are refused", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const poster = await pageAs(browser, "poster");
  await poster.goto("/post");

  const input = poster.locator('input[type="file"]').first();
  await expect(poster.getByText("Add at least one photo to continue.")).toBeVisible();
  await expect(poster.getByRole("button", { name: "CONTINUE" })).toBeDisabled();

  await input.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not a photo") });
  await expect(poster.getByText("notes.txt: use a JPEG, PNG or WebP photo.")).toBeVisible();

  await input.setInputFiles({ name: "huge.png", mimeType: "image/png", buffer: await pngOver5MB() });
  await expect(poster.getByText("huge.png: too big. Use a photo under 5 MB.")).toBeVisible();

  const sixteen = await Promise.all(Array.from({ length: 16 }, async (_, index) => ({ name: `p${index + 1}.png`, mimeType: "image/png", buffer: await pngPhoto(`#${(index + 1).toString(16).padStart(2, "0").repeat(3)}`) })));
  await input.setInputFiles(sixteen);
  await expect(poster.getByText("You can add up to 15 photos. Some were skipped.")).toBeVisible();
  await expect(poster.getByRole("img", { name: /^Photo \d+$/ })).toHaveCount(15);
});

test("an uploaded photo has its GPS location removed", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const poster = await pageAs(browser, "poster");
  const original = await jpegWithGps();
  expect((await sharp(original).metadata()).exif, "the test photo should start with GPS data").toBeTruthy();

  const res = await poster.request.post("/api/uploads", {
    multipart: { file: { name: "phone.jpg", mimeType: "image/jpeg", buffer: original } },
  });
  expect(res.ok()).toBeTruthy();
  const { url } = await res.json();
  const stored = await (await poster.request.get(`${BASE_URL}${url}`)).body();
  const meta = await sharp(stored).metadata();
  expect(meta.exif).toBeUndefined();
  expect(meta.format).toBe("webp");
});

test("required details block CONTINUE until they are filled in", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const poster = await pageAs(browser, "poster");
  await poster.goto("/post");
  await expect(poster.getByRole("button", { name: "CONTINUE" })).toBeDisabled(); // no photo yet
  await poster.locator('input[type="file"]').first().setInputFiles({ name: "a.png", mimeType: "image/png", buffer: await pngPhoto() });
  await expect(poster.getByRole("button", { name: "CONTINUE" })).toBeEnabled();
  await cont(poster);

  await expect(poster.getByRole("button", { name: "CONTINUE" })).toBeDisabled(); // no address yet
  await fillAddress(poster);

  await expect(poster.getByTestId("suggestion-status")).toContainText("Suggested from your photo");
  await poster.getByPlaceholder(/E\.g\. cardboards/).fill("");
  await expect(poster.getByRole("button", { name: "CONTINUE" })).toBeDisabled(); // a name is needed
  await poster.getByPlaceholder(/E\.g\. cardboards/).fill("Lamp");
  await expect(poster.getByRole("button", { name: "CONTINUE" })).toBeEnabled();
  await cont(poster);

  await expect(poster.getByRole("button", { name: "CONTINUE" })).toBeDisabled(); // no pick-up time yet
  await poster.getByRole("button", { name: "10:00–12:00" }).click();
  await expect(poster.getByRole("button", { name: "CONTINUE" })).toBeEnabled();
});

test("Post an item starts with the photo: there is no category to choose", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const poster = await pageAs(browser, "poster");
  await poster.goto("/post");
  await expect(poster.getByRole("heading", { name: "Add photos" })).toBeVisible();
  await expect(poster.getByRole("button", { name: "Give away" })).toHaveCount(0);
  await expect(poster.getByRole("button", { name: "Remove & recycle" })).toHaveCount(0);
  // It is the first step, so there is no back arrow, only close.
  await expect(poster.getByRole("button", { name: /back/i })).toHaveCount(0);

  // Photo, then address, then name and description, then the pick-up times.
  await poster.locator('input[type="file"]').first().setInputFiles({ name: "a.png", mimeType: "image/png", buffer: await pngPhoto() });
  await cont(poster);
  await expect(poster.getByRole("heading", { name: "Address" })).toBeVisible();
  await fillAddress(poster);
  await expect(poster.getByRole("heading", { name: "Name & description" })).toBeVisible();
  await fillDetails(poster, "Chair");
  await expect(poster.getByText("Pick a date")).toBeVisible();

  // Going back never lands on a category step.
  await poster.getByRole("button", { name: "Back" }).click();
  await expect(poster.getByRole("heading", { name: "Name & description" })).toBeVisible();
});

test("the price starts at 0 CAD", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const poster = await pageAs(browser, "poster");
  await goToTimes(poster);
  await poster.getByRole("button", { name: "10:00–12:00" }).click();
  await cont(poster);
  await expect(poster.getByRole("heading", { name: "My price", exact: true })).toBeVisible();
  await expect(poster.getByRole("heading", { name: "Floor and door code" })).toHaveCount(0);
  await expect(poster.getByRole("heading", { name: "Things not allowed by our terms" })).toHaveCount(0);
  await poster.getByRole("button", { name: "Back", exact: true }).click();
  await expect(poster.getByText("1/30 selected")).toBeVisible();
  await cont(poster);
  await expect(poster.getByLabel("Amount (CAD)", { exact: true })).toHaveValue("0");
});

test("a name and description are suggested from the photo, and typing is never overwritten", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const poster = await pageAs(browser, "poster");
  await addPhoto(poster);
  await fillAddress(poster);

  const title = poster.getByPlaceholder(/E\.g\. cardboards/);
  const description = poster.getByPlaceholder(/Add important information/);
  await expect(poster.getByTestId("suggestion-status")).toContainText("Suggested from your photo");
  await expect(title).toHaveValue("Simulated item");
  await expect(description).toHaveValue(/suggested description/i);

  await expect(poster.getByRole("button", { name: /^Suggest( again)?$/ })).toHaveCount(0);

  // Coming back to this step keeps what is there instead of suggesting again.
  await title.fill("Kept name");
  await description.fill("My own description");
  await cont(poster);
  await poster.getByRole("button", { name: "Back" }).click();
  await expect(poster.getByPlaceholder(/E\.g\. cardboards/)).toHaveValue("Kept name");
  await expect(poster.getByPlaceholder(/Add important information/)).toHaveValue("My own description");
});

test("a half-finished ad survives a reload and a trip to log in", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const visitor = await newPage(browser);
  await addPhoto(visitor);
  await fillAddress(visitor);
  await expect(visitor.getByTestId("suggestion-status")).toContainText("Suggested from your photo");
  await visitor.getByPlaceholder(/E\.g\. cardboards/).fill("Reload table");

  await visitor.reload(); // the name, the photo and the step are all still there
  await expect(visitor.getByPlaceholder(/E\.g\. cardboards/)).toHaveValue("Reload table");

  // Visiting the log in screen and coming back by any route finds the ad as it was.
  await visitor.goto("/login");
  await visitor.goto("/post");
  await expect(visitor.getByPlaceholder(/E\.g\. cardboards/)).toHaveValue("Reload table");
  await cont(visitor);
  await visitor.getByRole("button", { name: "Back" }).click();
  await expect(visitor.getByPlaceholder(/E\.g\. cardboards/)).toHaveValue("Reload table");
});

test("a visitor must sign in before publishing or saving; new email signup continues immediately @desktop", async ({ browser, request }, testInfo) => {
  await loadScenario(request, "empty");
  const visitor = await newPage(browser, testInfo.project.use.viewport);
  await fillWizard(visitor, "Walnut desk"); // no login needed to get this far

  await visitor.getByRole("checkbox", { name: /I confirm that what is being picked up/ }).check();
  await expect(visitor.getByRole("button", { name: "PUBLISH AD", exact: true })).toBeDisabled();
  await expect(visitor.getByRole("button", { name: "Save for later", exact: true })).toBeDisabled();
  await visitor.getByRole("button", { name: "PUBLISH AD", exact: true }).scrollIntoViewIfNeeded();
  const prompt = visitor.getByTestId("posting-sign-in-notice");
  await expect(prompt).toBeInViewport();
  await expect(prompt.getByRole("heading")).toHaveText("Sign in to post ads or save drafts");
  await expect(prompt.getByRole("link")).toBeInViewport();

  // Signing up brings them back to the finished ad with everything still in it, ready to publish.
  await prompt.getByRole("link", { name: "Log in or sign up" }).click();
  await visitor.waitForLoadState("networkidle");
  await signUp(visitor, "desk.seller@sim.test");
  await expect(visitor.getByText("Publish ad").first()).toBeVisible();
  await expect(visitor.getByText("2 options: ")).toBeVisible(); // the two times they picked are still there
  await visitor.getByRole("checkbox", { name: /I confirm that what is being picked up/ }).check();
  await visitor.getByRole("button", { name: "PUBLISH AD" }).click();
  await expect(visitor.getByRole("heading", { name: "Walnut desk" })).toBeVisible();

  await visitor.goto("/my-ads");
  await expect(visitor.getByRole("link", { name: /^Walnut desk Posted by/ })).toBeVisible();

  // Once published, the draft is gone: starting a new ad begins from the photo.
  await visitor.goto("/post");
  await expect(visitor.getByRole("heading", { name: "Add photos" })).toBeVisible();
});

test("the server refuses an ad from someone who isn't logged in", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const visitor = await newPage(browser);
  const res = await visitor.request.post("/api/ads", { data: { title: "Sneaky", timeSlots: [] } });
  expect(res.status()).toBe(401);
});

test("when publishing fails the person is told why, and the ad is still there to try again", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const poster = await pageAs(browser, "poster");
  await poster.goto("/post");
  await fillWizard(poster, "Oak shelf");
  await poster.getByRole("checkbox", { name: /I confirm that what is being picked up/ }).check();

  // The server refuses once with its own reason, then crashes once, then works.
  let attempt = 0;
  await poster.route("**/api/ads", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    attempt += 1;
    if (attempt === 1) return route.fulfill({ status: 400, json: { error: "A time slot you picked has already passed" } });
    if (attempt === 2) return route.fulfill({ status: 500, body: "Internal Server Error" });
    return route.continue();
  });

  const publish = poster.getByRole("button", { name: "PUBLISH AD" });
  await publish.click();
  await expect(poster.getByTestId("publish-error")).toContainText("A time slot you picked has already passed");
  await expect(publish).toBeEnabled();

  // Going back to fix something clears the old error, and it is not there when they return.
  await poster.getByRole("button", { name: "Back" }).click();
  await expect(poster.getByTestId("publish-error")).toHaveCount(0);
  await cont(poster);
  await expect(poster.getByTestId("publish-error")).toHaveCount(0);
  await poster.getByRole("checkbox", { name: /I confirm that what is being picked up/ }).check();

  await publish.click();
  await expect(poster.getByTestId("publish-error")).toContainText("Something went wrong on our side");

  await publish.click();
  await expect(poster.getByRole("heading", { name: "Oak shelf" })).toBeVisible();
});

test("times that have passed by publish time are taken off and named, and the ad can then be published", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const poster = await pageAs(browser, "poster");
  await poster.goto("/post");
  await fillWizard(poster, "Pine stool"); // picks 14:00 and 16:00 today
  await poster.getByRole("checkbox", { name: /I confirm that what is being picked up/ }).check();

  // Time moves on while the ad is being written: 14:00 is over, 16:00 is still to come.
  await request.post("/api/sim/clock", { data: { set: "2026-12-05T16:30:00" } });
  await poster.getByRole("button", { name: "PUBLISH AD" }).click();
  const error = poster.getByTestId("publish-error");
  await expect(error).toContainText("had already passed and were removed");
  await expect(error).toContainText("14:00–16:00");
  await expect(poster.getByText("16:00–18:00")).toBeVisible(); // the kept time
  await expect(poster.getByText("14:00–16:00").first()).toBeVisible();

  await poster.getByRole("checkbox", { name: /I confirm that what is being picked up/ }).check();
  await poster.getByRole("button", { name: "PUBLISH AD" }).click();
  await expect(poster.getByRole("heading", { name: "Pine stool" })).toBeVisible();
});


test("a returning seller opens the email link in a new tab without losing the unfinished ad", async ({ browser, request }) => {
  await loadScenario(request, "empty");
  const visitor = await newPage(browser);
  await fillWizard(visitor, "Returning seller desk");
  await visitor.getByTestId("posting-sign-in-notice").getByRole("link", { name: "Log in or sign up" }).click();
  await continueWithEmail(visitor, "buyer@sim.test");
  await expect(visitor.getByRole("heading", { name: "Check your email", exact: true })).toBeVisible();
  const emailTab = await visitor.context().newPage();
  await emailTab.goto(await latestSignInLink(visitor.request, "buyer@sim.test"));
  await expect(emailTab).toHaveURL(`${BASE_URL}/post`);
  await expect(emailTab.getByRole("heading", { name: "Publish ad", exact: true })).toBeVisible();
  await expect(emailTab.getByRole("img", { name: "Returning seller desk", exact: true })).toBeVisible();
  await expect(emailTab.getByText("2 options:", { exact: false })).toBeVisible();
  await expect(emailTab.getByRole("button", { name: "Save for later", exact: true })).toBeEnabled();
  expect(await (await request.get("/api/ads")).json()).toHaveLength(0);
});
