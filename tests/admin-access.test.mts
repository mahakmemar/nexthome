import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

test("analytics migration preserves existing accounts and ads without inventing history", () => {
  const Database = createRequire(import.meta.url)("better-sqlite3");
  const db = new Database(":memory:");
  try {
    const migration = "20261211000000_admin_analytics";
    for (const name of readdirSync("prisma/migrations").filter(name => name < migration).sort()) {
      db.exec(readFileSync(join("prisma/migrations", name, "migration.sql"), "utf8"));
    }
    db.prepare('INSERT INTO "User" (id, name, email, passwordHash) VALUES (?, ?, ?, ?)').run("owner", "Owner", "owner@example.test", "preserved-hash");
    db.exec(`INSERT INTO "Ad" (id, title, description, category, size, photos, address, timeSlots, price, serviceFee, total, posterId, updatedAt)
      VALUES ('existing-ad', 'Existing ad', 'Keep this ad', 'GIVE_AWAY', 'M', '[]', 'Vancouver', '[]', 0, 0, 0, 'owner', CURRENT_TIMESTAMP)`);
    db.exec(readFileSync(join("prisma/migrations", migration, "migration.sql"), "utf8"));
    assert.deepEqual(db.prepare('SELECT email, passwordHash, isAdmin, loginCount, lastLoginAt FROM "User"').get(), {
      email: "owner@example.test", passwordHash: "preserved-hash", isAdmin: 0, loginCount: 0, lastLoginAt: null,
    });
    assert.equal(db.prepare('SELECT title FROM "Ad" WHERE id = ?').get("existing-ad").title, "Existing ad");
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM "AdView"').get().count, 0);
    assert.deepEqual(db.pragma("foreign_key_check"), []);
  } finally { db.close(); }
});

test("unique guest migration corrects historical repeats without changing accounts, ads or visit timestamps", () => {
  const Database = createRequire(import.meta.url)("better-sqlite3");
  const db = new Database(":memory:");
  try {
    const migration = "20261211040000_unique_guest_views";
    for (const name of readdirSync("prisma/migrations").filter(name => name < migration).sort()) {
      db.exec(readFileSync(join("prisma/migrations", name, "migration.sql"), "utf8"));
    }
    db.exec(`INSERT INTO User (id,name,isAdmin,loginCount) VALUES ('seller','Seller',1,7),('buyer','Buyer',0,3);
      INSERT INTO Ad (id,title,description,category,size,photos,address,timeSlots,price,serviceFee,total,posterId,updatedAt)
      VALUES ('ad','Existing ad','Keep this ad','GIVE_AWAY','M','[]','Vancouver','[]',0,0,0,'seller',CURRENT_TIMESTAMP);
      INSERT INTO AdView (id,adId,visitorKey,userId,views,firstSeenAt,lastSeenAt) VALUES
      ('guest','ad','browser-one',NULL,3,1000,2000),
      ('guest-two','ad','browser-two',NULL,1,1000,2000),
      ('account','ad','account-key','buyer',4,1000,2000);`);
    const users = db.prepare('SELECT * FROM User ORDER BY id').all();
    const ads = db.prepare('SELECT * FROM Ad').all();
    const before = db.prepare('SELECT * FROM AdView ORDER BY id').all();
    const sql = readFileSync(join("prisma/migrations", migration, "migration.sql"), "utf8");
    db.exec(sql);
    db.exec(sql);
    assert.deepEqual(db.prepare('SELECT * FROM AdView ORDER BY id').all(), before.map((row: { userId: string | null; views: number }) => ({ ...row, views: row.userId ? row.views : 1 })));
    assert.deepEqual(db.prepare('SELECT * FROM User ORDER BY id').all(), users);
    assert.deepEqual(db.prepare('SELECT * FROM Ad').all(), ads);
    assert.deepEqual(db.pragma("foreign_key_check"), []);
  } finally { db.close(); }
});

test("operator access command grants and revokes only the named existing account", () => {
  const directory = mkdtempSync(join(tmpdir(), "swap-admin-"));
  const database = join(directory, "app.db");
  const env = { ...process.env, DATABASE_URL: `file:${database}` };
  const Database = createRequire(import.meta.url)("better-sqlite3");
  try {
    execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env, stdio: "pipe" });
    const db = new Database(database);
    db.prepare('INSERT INTO "User" (id, name, email) VALUES (?, ?, ?)').run("admin", "Admin", "owner@example.test");
    db.prepare('INSERT INTO "User" (id, name, email) VALUES (?, ?, ?)').run("other", "Other", "other@example.test");
    const run = (...args: string[]) => spawnSync(process.execPath, ["prisma/admin-access.mjs", ...args], { env, encoding: "utf8" });
    assert.equal(run("grant", "missing@example.test").status, 1);
    assert.equal(run("grant", "OWNER@example.test").status, 0);
    assert.deepEqual(db.prepare('SELECT id, isAdmin FROM "User" ORDER BY id').all(), [{ id: "admin", isAdmin: 1 }, { id: "other", isAdmin: 0 }]);
    assert.equal(run("revoke", "owner@example.test").status, 0);
    assert.equal(db.prepare('SELECT SUM(isAdmin) AS admins FROM "User"').get().admins, 0);
    db.close();
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
