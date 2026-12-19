import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { facebookCommunityOptions, facebookGroupInput, facebookGroupSelection, normalizeFacebookGroupUrl } from "../src/lib/facebook-groups";
import { VANCOUVER_FACEBOOK_COMMUNITIES } from "../src/content/facebook-communities";

const first = { name: "Vancouver fixture group", url: "https://www.facebook.com/groups/123456/" };
const second = { name: "Another fixture group", url: "https://www.facebook.com/groups/987654/" };

test("community suggestions merge with a user's saved selections without duplicates or cross-user state", () => {
  const suggested = [first, second];
  const saved = [{ ...first, id: "own-group", isSelected: true }];
  assert.deepEqual(facebookCommunityOptions(saved, suggested), [{ ...first, id: "own-group", isSelected: true, suggested: true }, { ...second, isSelected: false, suggested: true }]);
  assert.equal(facebookCommunityOptions([], suggested)[0].isSelected, false);
  assert.equal(facebookCommunityOptions([{ ...saved[0], isSelected: false }], suggested)[0].isSelected, false);
  assert.deepEqual(facebookCommunityOptions([{ ...second, id: "custom", isSelected: true }], [first])[1], { ...second, id: "custom", isSelected: true, suggested: false });
});

test("selection inputs require booleans and reject client ownership fields", () => {
  assert.equal(facebookGroupInput.parse(first).isSelected, false);
  assert.equal(facebookGroupInput.parse({ ...first, isSelected: true }).isSelected, true);
  assert.deepEqual(facebookGroupSelection.parse({ id: "own-group", isSelected: false }), { id: "own-group", isSelected: false });
  for (const input of [{ id: "own-group" }, { id: "own-group", isSelected: "true" }, { id: "own-group", isSelected: true, userId: "someone-else" }]) assert.equal(facebookGroupSelection.safeParse(input).success, false);
});

test("curated communities use unique canonical Facebook group URLs and valid names", () => {
  assert.equal(new Set(VANCOUVER_FACEBOOK_COMMUNITIES.map(group => group.url)).size, VANCOUVER_FACEBOOK_COMMUNITIES.length);
  for (const group of VANCOUVER_FACEBOOK_COMMUNITIES) {
    assert.equal(normalizeFacebookGroupUrl(group.url), group.url);
    assert.equal(facebookGroupInput.safeParse(group).success, true);
  }
});

test("selection migration preserves existing favourites, starts unchecked and retains account cascade", () => {
  const Database = createRequire(import.meta.url)("better-sqlite3");
  const db = new Database(":memory:");
  try {
    db.pragma("foreign_keys = ON"); db.exec('CREATE TABLE User (id TEXT PRIMARY KEY); INSERT INTO User(id) VALUES (\'owner\');');
    db.exec(readFileSync("prisma/migrations/20261219010000_saved_facebook_groups/migration.sql", "utf8"));
    db.prepare('INSERT INTO FacebookGroup(id,userId,name,url) VALUES(?,?,?,?)').run("existing", "owner", first.name, first.url);
    db.exec(readFileSync("prisma/migrations/20261219020000_facebook_group_selection/migration.sql", "utf8"));
    assert.deepEqual(db.prepare('SELECT name,url,isSelected FROM FacebookGroup').get(), { ...first, isSelected: 0 });
    db.prepare('UPDATE FacebookGroup SET isSelected=? WHERE id=? AND userId=?').run(1, "existing", "owner");
    assert.equal((db.prepare('SELECT isSelected FROM FacebookGroup').get() as { isSelected: number }).isSelected, 1);
    db.prepare('DELETE FROM User WHERE id=?').run("owner");
    assert.equal((db.prepare('SELECT count(*) AS n FROM FacebookGroup').get() as { n: number }).n, 0);
    assert.deepEqual(db.pragma("foreign_key_check"), []);
  } finally { db.close(); }
});
