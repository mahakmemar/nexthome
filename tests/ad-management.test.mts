import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

test("ad management migration preserves existing bookings, photos, prices and administrator access", () => {
  const Database = createRequire(import.meta.url)("better-sqlite3");
  const db = new Database(":memory:");
  try {
    const migration = "20261211010000_ad_management";
    for (const name of readdirSync("prisma/migrations").filter(name => name < migration).sort()) db.exec(readFileSync(join("prisma/migrations", name, "migration.sql"), "utf8"));
    db.exec(`INSERT INTO User (id,name,email,isAdmin) VALUES ('seller','Seller','seller@example.test',1), ('buyer','Buyer','buyer@example.test',0);
      INSERT INTO Ad (id,title,description,category,size,photos,address,timeSlots,price,serviceFee,total,posterId,updatedAt,status,claimedById,claimedSlot)
      VALUES ('booked','Existing item','Original details','GIVE_AWAY','M','["/uploads/photo.webp"]','Vancouver','["2026-12-12@14-15"]',17.25,0,17.25,'seller',CURRENT_TIMESTAMP,'CLAIMED','buyer','2026-12-12@14-15')`);
    const before = db.prepare('SELECT * FROM Ad').get();
    db.exec(readFileSync(join("prisma/migrations", migration, "migration.sql"), "utf8"));
    assert.deepEqual(db.prepare('SELECT * FROM Ad').get(), { ...before, isPaused: 0, contentVersion: 0 });
    assert.equal(db.prepare('SELECT isAdmin FROM User WHERE id=?').get("seller").isAdmin, 1);
    assert.deepEqual(db.pragma("foreign_key_check"), []);
  } finally { db.close(); }
});
