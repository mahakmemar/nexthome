import assert from "node:assert/strict";
import { test } from "node:test";
import { marketplaceExport } from "../src/lib/marketplace-export";
import { checkedListing, isComposer } from "../browser-extension/marketplace-helper/protocol.js";
const origin = "https://theswapcommunity.com";
const photo="/uploads/11111111-1111-4111-8111-111111111111.webp";
const ad = { id:"fixture-ad", title:"Oak chair", description:"A lovely chair.", price:12.5, photos:JSON.stringify([photo,"https://other.invalid/photo.webp"]),publicArea:"Vancouver", address:"PRIVATE ADDRESS",doorCode:"PRIVATE CODE",claimedById:"PRIVATE BUYER" };

test("Marketplace transfer contains both canonical links, exact public details and only app photos",()=>{
 const listing=marketplaceExport(ad,origin);
 assert.equal(listing.title,ad.title);assert.equal(listing.price,12.5);
 assert(listing.description.includes(ad.description));assert(listing.description.includes("CAD 12.50"));assert(listing.description.includes("Pickup area: Vancouver"));
 assert(listing.description.includes(origin+"/ads/fixture-ad"));assert(listing.description.includes(origin+"/"));
 assert.deepEqual(listing.photoUrls,[origin+photo]);assert.equal(listing.photoCount,2);
 const data=JSON.stringify(listing);for(const secret of [ad.address,ad.doorCode,ad.claimedById])assert(!data.includes(secret));
 assert.equal(checkedListing(listing,origin).adUrl,listing.adUrl);
});
test("free and seller-paid ads have correct Marketplace price and explanation",()=>{
 const free=marketplaceExport({...ad,price:0},origin);assert.equal(free.price,0);assert(free.description.includes("Free."));
 const paid=marketplaceExport({...ad,price:-12.5},origin);assert.equal(paid.price,0);assert(paid.description.includes("I pay CAD 12.50 for pickup."));
});
test("helper rejects foreign links, remote photos, invalid prices and non-composer pages",()=>{
 const listing=marketplaceExport(ad,origin);
 for(const patch of [{adUrl:origin+"/ads/other"},{appUrl:"https://other.invalid/"},{photoUrls:["https://other.invalid/one.webp"]},{photoUrls:[origin+"/api/admin"]},{photoUrls:[origin+photo+"?token=secret"]},{price:-1},{version:2},{description:"Missing the links"},{description:listing.adUrl}])assert.throws(()=>checkedListing({...listing,...patch},origin));
 assert(isComposer("https://www.facebook.com/marketplace/create/item/"));
 for(const url of ["https://evil.invalid/marketplace/create/item/","https://www.facebook.com/login/","https://www.facebook.com/marketplace/create/item-other"])assert(!isComposer(url));
});
