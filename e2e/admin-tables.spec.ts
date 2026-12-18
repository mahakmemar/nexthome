import { expect, test } from "@playwright/test";
import { loadScenario, pageAs } from "./sim";

test("every Admin table starts closed and opens with its own keyboard-accessible arrow @desktop", async ({ browser, request }, info) => {
  await loadScenario(request,"admin-dashboard");
  const admin=await pageAs(browser,"poster",info.project.use.viewport);
  await admin.goto("/admin");
  const tables=admin.locator("table");
  expect(await tables.count()).toBeGreaterThanOrEqual(4);
  for(let i=0;i<await tables.count();i++) {
    const table=tables.nth(i);
    const disclosure=table.locator('xpath=ancestor::details[@data-admin-table][1]');
    await expect(disclosure).toHaveCount(1);
    const summary=disclosure.locator(":scope > summary");
    await expect(disclosure).not.toHaveAttribute("open", "");
    await expect(table).toBeHidden();
    await summary.click();
    await expect(table).toBeVisible();
    await summary.click();await expect(table).toBeHidden();
    await summary.focus();await summary.press("Enter");await expect(table).toBeVisible();
  }
  await expect(admin.getByRole("region",{name:"Posted ads",exact:true}).getByRole("table")).toBeVisible();
  await admin.reload();
  for (const table of await admin.locator("table").all()) await expect(table).toBeHidden();
});
