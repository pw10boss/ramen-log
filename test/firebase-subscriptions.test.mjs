import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

async function loadFirebase() {
  const subscriptions = [];
  const source = (await readFile(new URL("../js/firebase.js", import.meta.url), "utf8"))
    .replace(/import\s+(?:\{[\s\S]*?\})\s+from\s+"https:[^"]+";\s*/g, "")
    .replace(/^export /gm, "")
    + "\nglobalThis.exports = { subscribeUsers, subscribeCollections };";
  const context = {
    initializeApp: () => ({}), getFirestore: () => ({}),
    collection: (_db, name) => name,
    onSnapshot: (name, success, error) => subscriptions.push({ name, success, error }),
    console
  };
  vm.runInNewContext(source, context);
  return { ...context.exports, subscriptions };
}

function options(onUsersUpdated) {
  return {
    normalizeAccountName: (name) => String(name || "").trim(),
    normalizePassword: (password) => password,
    getDefaultUsers: () => [{ name: "ADMIN" }],
    getActiveUserName: () => "ゲスト",
    setActiveUserName() {},
    MASTER_NAME: "ADMIN", DEFAULT_MASTER_PASSWORD: "0000",
    TEST_USER_NAME: "TEST", DEFAULT_TEST_PASSWORD: "1111",
    GUEST_NAME: "ゲスト", rebuildFavoriteSet() {}, setSyncState() {},
    onUsersUpdated, onShopsUpdated() {}, onFavoritesUpdated() {},
    onEntriesUpdated() {}, onBugReportsUpdated() {}
  };
}

test("shared account subscription reads users without subscribing to app data", async () => {
  const firebase = await loadFirebase();
  let users;
  firebase.subscribeUsers(options((next) => { users = next; }));
  assert.deepEqual(firebase.subscriptions.map((item) => item.name), ["ramen_users"]);
  await firebase.subscriptions[0].success({
    empty: false,
    docs: [{ id: "user_alice", data: () => ({ name: "Alice", password: "1234" }) }]
  });
  assert.equal(users.find((user) => user.name === "Alice").password, "1234");
});

test("ramen keeps subscribing to its existing app-specific collections", async () => {
  const firebase = await loadFirebase();
  firebase.subscribeCollections(options(() => {}));
  assert.deepEqual(firebase.subscriptions.map((item) => item.name), [
    "ramen_users", "ramen_shops", "ramen_favorites", "ramen_entries", "ramen_bug_reports"
  ]);
});

test("report subscription retains the originating app and legacy reports", async () => {
  const firebase = await loadFirebase();
  let reports;
  const settings = options(() => {});
  settings.onBugReportsUpdated = (next) => { reports = next; };
  firebase.subscribeCollections(settings);
  firebase.subscriptions.find((item) => item.name === "ramen_bug_reports").success({
    docs: [
      { id: "home", data: () => ({ appId: "home", title: "Home" }) },
      { id: "legacy", data: () => ({ title: "Old" }) }
    ]
  });
  assert.equal(reports[0].appId, "home");
  assert.equal(reports[1].appId, "");
});
