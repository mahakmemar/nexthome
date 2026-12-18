import assert from "node:assert/strict";
import { test } from "node:test";
import { validMarketplaceStoreUrl } from "../src/lib/marketplace-store";
const id="a".repeat(32), url=`https://chromewebstore.google.com/detail/swapcommunity/${id}`;
test("store installation is unavailable until a valid real-detail URL is configured",()=>{
 assert.equal(validMarketplaceStoreUrl(undefined),null);assert.equal(validMarketplaceStoreUrl(""),null);
 assert.equal(validMarketplaceStoreUrl(url),url);
 assert.equal(validMarketplaceStoreUrl(url+"?hl=en&utm_source=test#overview"),url);
 for(const input of ["javascript:alert(1)","http://chromewebstore.google.com/detail/"+id,"https://other.invalid/detail/"+id,"https://chromewebstore.google.com/search/helper",`https://attacker@chromewebstore.google.com/detail/${id}`,"https://chromewebstore.google.com/detail/not-an-id",`https://chromewebstore.google.com/detail/${'z'.repeat(32)}`])assert.equal(validMarketplaceStoreUrl(input),null,input);
});
