import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { loadScenario, pageAs } from "./sim";

test("the theme switcher changes the theme and remembers it", async ({ page, request }) => {
  await loadScenario(request, "booked-ads");
  await page.goto("/");
  await page.getByRole("button", { name: "Switch to Sunset theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "sunset");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "sunset");
  await page.getByRole("button", { name: "Switch to Brand theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "brand");
});

test("main pages pass an automatic accessibility check, in every theme", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  // A conversation on a booked ad, so its colours are checked too.
  const writer = await pageAs(browser, "buyer");
  await writer.request.post(`/api/ads/${ads.dated}/messages`, { data: { body: "See you at ten" } });
  const replier = await pageAs(browser, "poster");
  await replier.request.post(`/api/ads/${ads.dated}/messages`, { data: { body: "Great, the gate is open" } });
  const problems: string[] = [];
  // The seller and the buyer see different things on a booked ad, so check both.
  for (const persona of ["poster", "buyer"] as const) {
    for (const theme of ["brand", "sunset", "mono"]) {
      const page = await pageAs(browser, persona);
      await page.addInitScript((t) => window.localStorage.setItem("theme", t), theme);
      const paths = ["/", "/ads", "/my-ads", "/account", "/post", "/login", "/signup", "/sim"];
      for (const id of Object.values(ads)) paths.push(`/ads/${id}`);
      for (const path of paths) {
        await page.goto(path);
        // Colour contrast is checked everywhere except /sim: that page is the developer control
        // panel, not part of the product's look.
        const builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]);
        const { violations } = await (path === "/sim" ? builder.disableRules(["color-contrast"]) : builder).analyze();
        for (const v of violations) problems.push(`${persona}/${theme} ${path}: ${v.id} (${v.impact}) - ${v.help} [${v.nodes.length}x]`);
      }
      await page.context().close();
    }
  }
  expect(problems, problems.join("\n")).toEqual([]);
});
