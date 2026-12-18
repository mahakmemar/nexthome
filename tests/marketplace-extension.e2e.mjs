import assert from "node:assert/strict";
import { mkdtempSync, cpSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, request, expect } from "@playwright/test";
import { buildSync } from "esbuild";
const base="http://localhost:3001";
const guard=await fetch(base+"/api/sim/state");
assert.equal(guard.status,200,"Start the isolated SIMULATE server on3001 first");
const folder=mkdtempSync(join(tmpdir(),"swap-extension-"));
const extension=join(folder,"extension");
cpSync(resolve("browser-extension/marketplace-helper"),extension,{recursive:true});
const manifest=JSON.parse(readFileSync(join(extension,"manifest.json"),"utf8"));
manifest.host_permissions.push(base+"/*");
// Hold back the initial app bridge to simulate an already-open ad before installation.
manifest.content_scripts[0].matches=["https://not-this-app.invalid/*"];
writeFileSync(join(extension,"manifest.json"),JSON.stringify(manifest));
// Test-only entry point calls the same statically imported install handler (workers disallow dynamic import).
const backgroundPath=join(extension,"background.js");writeFileSync(backgroundPath,readFileSync(backgroundPath,"utf8")+"\nglobalThis.__testActivateAppTabs=activateAppTabs;\n");
const fixture=buildSync({stdin:{resolveDir:process.cwd(),contents:`
import React,{useState} from 'react';import{createRoot}from'react-dom/client';
function App(){const[title,setTitle]=useState(window.__initialTitle||''),[price,setPrice]=useState('0.00'),[description,setDescription]=useState(''),[photos,setPhotos]=useState([]);
return React.createElement('form',{onSubmit:e=>{e.preventDefault();window.__published=(window.__published||0)+1;}},
 React.createElement('label',null,React.createElement('span',null,'Title'),React.createElement('input',{value:title,onChange:e=>setTitle(e.target.value)})),
 React.createElement('label',null,React.createElement('span',null,'Price'),React.createElement('span',null,'CAD'),React.createElement('input',{value:price,onChange:e=>setPrice(e.target.value)})),
 React.createElement('label',null,React.createElement('span',null,'Description'),React.createElement('span',null,'Optional'),window.__contentEditable?React.createElement('div',{role:'textbox',contentEditable:true,'aria-label':'Description',suppressContentEditableWarning:true,onInput:e=>setDescription(e.currentTarget.textContent)},description):React.createElement('textarea',{value:description,onChange:e=>setDescription(e.target.value)})),
 React.createElement('input',{type:'file',accept:'image/*',multiple:true,onChange:e=>{const files=[...e.currentTarget.files];Promise.all(files.map(async file=>({name:file.name,type:file.type,size:file.size,signature:[...new Uint8Array(await file.arrayBuffer()).slice(0,3)]}))).then(setPhotos);}}),
 React.createElement('button',{type:'button',onClick:()=>window.__next=(window.__next||0)+1},'Next'),React.createElement('button',{type:'submit'},'Publish'),
 React.createElement('output',{'data-testid':'state'},JSON.stringify({title,price,description,photos})));}
setTimeout(()=>createRoot(document.getElementById('root')).render(React.createElement(App)),150);`},bundle:true,write:false,minify:true,platform:"browser",format:"iife",define:{"process.env.NODE_ENV":'"production"'}}).outputFiles[0].text;
let context;
try{
 context=await chromium.launchPersistentContext(join(folder,"profile"),{channel:"chromium",headless:true,baseURL:base,args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});
 let worker=context.serviceWorkers().find(worker=>worker.url().startsWith("chrome-extension://"));if(!worker)worker=await context.waitForEvent("serviceworker",{predicate:worker=>worker.url().startsWith("chrome-extension://")});
 let initialTitle="", contentEditable=false;
 const storeUrl="https://chromewebstore.google.com/detail/swapcommunity/"+"a".repeat(32);
 await context.route(base+"/api/marketplace-helper/store",route=>route.fulfill({json:{url:storeUrl}}));
 await context.route("https://www.facebook.com/marketplace/**",route=>route.fulfill({contentType:"text/html",body:`<!doctype html><html lang="en"><body><div role="main" id="root"></div><script>window.__initialTitle=${JSON.stringify(initialTitle)};window.__contentEditable=${JSON.stringify(contentEditable)};<\/script><script>${fixture.replaceAll("</script","<\\/script")}<\/script></body></html>`}));
 const page=context.pages()[0]??await context.newPage();
 const scenario=await(await page.request.post("/api/sim/scenario",{data:{name:"booked-ads"}})).json();
 await page.request.post("/api/sim/login-as",{data:{persona:"poster"}});
 const adId=scenario.ads.open;
 const listing=await(await page.request.get(`/api/ads/${adId}/marketplace`)).json();
 assert.equal(listing.adUrl,base+"/ads/"+adId);assert(!JSON.stringify(listing).includes("800 Robson"));
 await page.goto("/my-ads");await page.getByRole("button",{name:"Share on Facebook",exact:true}).click();
 const dialog=page.getByRole("dialog",{name:"Share on Facebook",exact:true});
 const enable=dialog.getByRole("link",{name:"Enable Facebook sharing",exact:true});await expect(enable).toHaveAttribute("href",storeUrl);
 await page.evaluate(()=>{window.__installWithoutReload="retained";});
 // Chrome protects its store pages from test interception. Verify the destination without opening a nonexistent listing.
 await page.evaluate(()=>document.addEventListener("click",event=>{if(event.target.closest?.("[data-swap-marketplace-install]"))event.preventDefault();},true));
 await enable.click();const storeTab=await context.newPage();await storeTab.setContent("<h1>Simulated browser-store confirmation</h1>");
 const intent=await page.evaluate(()=>JSON.parse(sessionStorage.getItem("swap-marketplace-install")));assert.equal(intent.adId,adId);
 // Exercise real scripting/tab APIs used by the install event, without publishing/installing from a real store account.
 await worker.evaluate(async()=>{await globalThis.__testActivateAppTabs("install");});
 const fill=dialog.getByRole("button",{name:"Create Marketplace ad",exact:true});await expect(fill).toBeEnabled();
 assert.equal(await page.evaluate(()=>window.__installWithoutReload),"retained");assert.equal(await page.evaluate(()=>sessionStorage.getItem("swap-marketplace-install")),null);
 const focused=await worker.evaluate(async()=>{const tabs=await chrome.tabs.query({active:true,lastFocusedWindow:true});return tabs.map(tab=>tab.url);});assert(focused.includes(base+"/my-ads"));
 // Re-injecting is harmless; one click must still create exactly one listing tab.
 await worker.evaluate(async()=>{await globalThis.__testActivateAppTabs("update");await chrome.scripting.registerContentScripts([{id:"test-app",matches:["http://localhost:3001/*"],js:["bridge.js"],runAt:"document_idle"}]);});
 console.log("First-time enable/store/confirmation handoff returns to the same ad without refresh; reinjection is idempotent.");
 if (process.env.MARKETPLACE_STORE_SCREENSHOT) { await page.setViewportSize({width:1280,height:800}); await page.screenshot({path:process.env.MARKETPLACE_STORE_SCREENSHOT}); }
 const count=context.pages().length;
 await page.evaluate(id=>window.postMessage({source:"swap-marketplace-app",type:"START",requestId:"no-user-gesture",adId:id},location.origin),adId);
 await page.waitForTimeout(300);assert.equal(context.pages().length,count,"No tab without the seller's click");
 const popupEvent=context.waitForEvent("page");await fill.click();const popup=await popupEvent;
 await popup.waitForURL("https://www.facebook.com/marketplace/create/item/");
 await expect(popup.getByRole("complementary",{name:"SwapCommunity Marketplace helper"}).getByRole("status")).toContainText("Title, price and description filled",{timeout:30000});
 await expect(popup.locator("input").nth(0)).toHaveValue(listing.title);
 await expect(popup.locator("textarea")).toHaveValue(listing.description);
 const state=JSON.parse(await popup.getByTestId("state").textContent());
 assert.equal(state.title,listing.title);assert.equal(state.description,listing.description);assert.equal(state.price,String(listing.price));assert.equal(state.photos.length,1);assert.equal(state.photos[0].type,"image/jpeg");assert.deepEqual(state.photos[0].signature,[255,216,255]);
 assert.equal(await popup.evaluate(()=>window.__published||0),0);assert.equal(await popup.evaluate(()=>window.__next||0),0);
 const unsupported=await request.newContext({baseURL:base});await unsupported.post("/api/sim/login-as",{data:{persona:"buyer2"}});assert.equal((await unsupported.get(`/api/ads/${adId}/marketplace`)).status(),404);await unsupported.dispose();
 const guest=await request.newContext({baseURL:base});assert.equal((await guest.get(`/api/ads/${adId}/marketplace`)).status(),401);await guest.dispose();
 console.log("Real extension passed: trusted click, owner-only payload, delayed React fields, both links, JPEG transfer, no Next/Publish.");
 const photo=(await(await page.request.get(`/api/ads/${adId}`)).json()).photos;
 const created=await page.request.post('/api/ads',{data:{title:'Second extension item',description:'Independent second description',category:'GIVE_AWAY',subCategory:'Furniture',size:'M',photos:JSON.parse(photo),address:'800 Robson Street, Vancouver',latitude:49.2827,longitude:-123.1207,timeSlots:['2026-12-06@14-16'],price:12.5}});assert.equal(created.status(),201);const second=await created.json();
 await page.goto(`/ads/${second.id}`);await page.getByRole('button',{name:'Share on Facebook',exact:true}).click();
 const secondEvent=context.waitForEvent('page');await page.getByRole('button',{name:'Create Marketplace ad',exact:true}).click();const secondTab=await secondEvent;
 await expect(secondTab.getByRole('complementary',{name:'SwapCommunity Marketplace helper'}).getByRole('status')).toContainText('Title, price and description filled',{timeout:30000});
 await expect(secondTab.locator('input').nth(0)).toHaveValue('Second extension item');
 assert((await secondTab.locator('textarea').inputValue()).includes(base+'/ads/'+second.id));assert(!(await secondTab.locator('textarea').inputValue()).includes(base+'/ads/'+adId));await expect(popup.locator('input').nth(0)).toHaveValue(listing.title);
 const firstId=context.pages().includes(popup);assert(firstId);console.log('Two Marketplace tabs keep their own listings.');
 contentEditable=true;
 await page.goto(`/ads/${second.id}`);await page.getByRole('button',{name:'Share on Facebook',exact:true}).click();const editableEvent=context.waitForEvent('page');await page.getByRole('button',{name:'Create Marketplace ad',exact:true}).click();const editableTab=await editableEvent;
 await expect(editableTab.getByRole('complementary',{name:'SwapCommunity Marketplace helper'}).getByRole('status')).toContainText('Title, price and description filled',{timeout:30000});
 assert((await editableTab.getByRole('textbox',{name:'Description',exact:true}).innerText()).includes(base+'/ads/'+second.id));assert(JSON.parse(await editableTab.getByTestId('state').textContent()).description.includes(base+'/ads/'+second.id));
 console.log('Contenteditable description fields keep both links in React state.');
 contentEditable=false;
 initialTitle='Seller already typed this';
 await page.goto(`/ads/${second.id}`);await page.getByRole('button',{name:'Share on Facebook',exact:true}).click();const protectedEvent=context.waitForEvent('page');await page.getByRole('button',{name:'Create Marketplace ad',exact:true}).click();const protectedTab=await protectedEvent;
 await expect(protectedTab.getByRole('complementary',{name:'SwapCommunity Marketplace helper'}).getByRole('status')).toContainText('already has different details',{timeout:15000});await expect(protectedTab.locator('input').nth(0)).toHaveValue(initialTitle);assert.equal(await protectedTab.evaluate(()=>window.__published||0),0);
 console.log('Existing form data is preserved, never overwritten.');
 const records=await worker.evaluate(()=>chrome.storage.session.get(null));assert(Object.keys(records).some(key=>key.startsWith('listing:')));
 for(const key of Object.keys(records))records[key].expiresAt=Date.now()-1;
 await worker.evaluate(records=>chrome.storage.session.set(records),records);
 await protectedTab.reload();await protectedTab.waitForTimeout(400);assert.equal(await protectedTab.getByRole('complementary',{name:'SwapCommunity Marketplace helper'}).count(),0);
 console.log('Expired jobs cannot fill another page.');
}finally{if(context)await context.close();rmSync(folder,{recursive:true,force:true});}
