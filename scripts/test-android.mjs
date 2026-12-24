import { chromium } from "playwright-core";
import express from "express";
import { once } from "node:events";
import assert from "node:assert/strict";

const app = express();
app.use(express.static("android/app/src/main/assets/public"));
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const base = "http://127.0.0.1:" + server.address().port;
let browser;
try {
  browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || "chrome", headless:true});
  const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("response", r => { if (r.status() >= 400) errors.push(r.url()); });
  page.on("websocket", ws => errors.push(ws.url()));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === base && !url.pathname.startsWith("/api/")) return route.continue();
    errors.push(url.href);
    return route.abort();
  });
  await page.goto(base);
  const portraits = await page.evaluate(async () => {
    const load = async path => (await (await fetch(path)).json()).map(c => [c.id, c.image]);
    const roster = await load("/roster.json");
    const fighters = await load("/fighters.json");
    await Promise.all(roster.map(async ([, src]) => {
      const image = new Image();
      image.src = src;
      await image.decode();
    }));
    return { roster, fighters };
  });
  assert.deepEqual(portraits.roster, portraits.fighters);
  for (const [id, src] of portraits.roster) {
    assert.notEqual(src, "/images/fighters/" + id + ".svg", "Missing portrait for fighter " + id);
  }
  console.log("Offline portraits decoded:", portraits.roster.length);
  assert.equal(await page.getByRole("button",{name:"Multiplayer"}).count(),1);
  await page.getByText("Single Player").click();
  await page.getByRole("button",{name:"Select characters"}).click();
  const cards = page.locator(".fighter-grid [role=button][aria-pressed]");
  await cards.first().waitFor();
  assert.ok(await cards.count() >= 4);
  for (let i=0; i<4; i++) await cards.nth(i).press("Enter");
  await page.getByRole("button",{name:/^confirm( team)?$/i}).click();
  await page.getByRole("button",{name:/start battle/i}).click();
  await page.locator(".battle-slot").nth(3).waitFor();
  await page.getByRole("button",{name:/confirm moves/i}).waitFor({timeout:30000});
  assert.deepEqual(errors,[]);
  console.log("Offline portrait smoke test passed. Four active cards, no APIs, remote assets or sockets.");
} finally {
  await browser?.close();
  server.close();
}
