import { expect, test } from "@playwright/test";
import { loadScenario, pageAs } from "./sim";
const storeUrl="https://chromewebstore.google.com/detail/swapcommunity/"+"a".repeat(32);
test("first use links directly to the store and retains the selected ad without technical setup @desktop",async({browser,request},info)=>{
 const {ads}=await loadScenario(request,"booked-ads");const seller=await pageAs(browser,"poster",info.project.use.viewport);
 await seller.route("**/api/marketplace-helper/store",route=>route.fulfill({json:{url:storeUrl}}));
 await seller.goto("/my-ads");await seller.getByRole("button",{name:"Share on Facebook",exact:true}).click();
 const dialog=seller.getByRole("dialog",{name:"Share on Facebook",exact:true});
 const enable=dialog.getByRole("link",{name:"Enable Facebook sharing",exact:true});await expect(enable).toHaveAttribute("href",storeUrl);
 // Exercise the app click/intent without navigating to a fabricated store listing.
 await expect(enable).toHaveAttribute("target","_blank");
 await seller.evaluate(()=>document.addEventListener("click",event=>{if((event.target as Element).closest("[data-swap-marketplace-install]"))event.preventDefault();},true));
 await enable.click();
 const saved=await seller.evaluate(()=>JSON.parse(sessionStorage.getItem("swap-marketplace-install")!));expect(saved.adId).toBe(ads.open);expect(saved.startedAt).toBeGreaterThan(0);
 await expect(dialog).toBeVisible();await expect(dialog.getByRole("link",{name:/Download|Developer/})).toHaveCount(0);
});
test("unconfigured store is explicit, hides developer setup, and keeps manual sharing @desktop",async({browser,request},info)=>{
 await loadScenario(request,"booked-ads");const seller=await pageAs(browser,"poster",info.project.use.viewport);
 const result=await seller.request.get("/api/marketplace-helper/store");expect(result.status()).toBe(200);expect((await result.json()).url).toBeNull();
 await seller.goto("/marketplace-helper");await expect(seller.getByRole("heading",{name:"Enable Facebook sharing",exact:true})).toBeVisible();
 await expect(seller.getByRole("button",{name:"Add to Chrome",exact:true})).toBeDisabled();await expect(seller.getByRole("status")).toContainText("coming soon");
 await expect(seller.getByText(/Load unpacked|Developer mode|chrome:\/\/extensions/)).toHaveCount(0);
 await seller.goto("/my-ads");await seller.getByRole("button",{name:"Share on Facebook",exact:true}).click();
 const dialog=seller.getByRole("dialog",{name:"Share on Facebook",exact:true});await expect(dialog.getByRole("button",{name:"Enable Facebook sharing",exact:true})).toBeDisabled();await expect(dialog.getByRole("link",{name:/Open Marketplace manually/})).toHaveAttribute("href","https://www.facebook.com/marketplace/create/item/");
 expect(await seller.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
