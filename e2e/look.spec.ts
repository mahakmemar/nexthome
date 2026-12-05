import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { loadScenario, pageAs } from "./sim";

test("main pages pass an automatic accessibility check, in the brand theme", async ({ browser, request }) => {
  const { ads } = await loadScenario(request, "booked-ads");
  // A conversation on a booked ad, so its colours are checked too.
  const writer = await pageAs(browser, "buyer");
  await writer.request.post(`/api/ads/${ads.dated}/messages`, { data: { body: "See you at ten" } });
  const replier = await pageAs(browser, "poster");
  await replier.request.post(`/api/ads/${ads.dated}/messages`, { data: { body: "Great, the gate is open" } });
  const problems: string[] = [];
  // The seller and the buyer see different things on a booked ad, so check both.
  for (const persona of ["poster", "buyer"] as const) {
    // The colour theme selector was removed from the app, so people only ever see the brand theme.
    for (const theme of ["brand"]) {
      const page = await pageAs(browser, persona);
      await page.addInitScript((t) => window.localStorage.setItem("theme", t), theme);
      const paths = ["/", "/ads", "/my-ads", "/account", "/post", "/login", "/sim"];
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
