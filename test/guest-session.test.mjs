import test from "node:test";
import assert from "node:assert/strict";

const storage = new Map([["ramen_log_active_user_v1", "ADMIN"]]);
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: (key) => storage.delete(key)
};

const {
  ACTIVE_USER_STORAGE_KEY,
  GUEST_NAME,
  canDeleteItem,
  canEditInfo,
  isCurrentUserMaster,
  isGuestUser,
  loadActiveUserName,
  setActiveUser,
  state
} = await import("../js/state.js");

test("a previous automatic admin session starts as guest", () => {
  assert.equal(ACTIVE_USER_STORAGE_KEY, "ramen_log_active_user_v2");
  assert.equal(loadActiveUserName(), GUEST_NAME);
});

test("guest sessions do not have edit or delete permissions", () => {
  state.activeUserName = GUEST_NAME;
  assert.equal(isGuestUser(), true);
  assert.equal(isCurrentUserMaster(), false);
  assert.equal(canEditInfo({ id: "shop1", createdBy: "ADMIN" }), false);
  assert.equal(canDeleteItem({ id: "shop1", createdBy: "ADMIN" }), false);
});

test("explicit login persists, and logout clears the active user", () => {
  setActiveUser("TEST");
  assert.equal(loadActiveUserName(), "TEST");
  setActiveUser(GUEST_NAME);
  assert.equal(loadActiveUserName(), GUEST_NAME);
  assert.equal(storage.has(ACTIVE_USER_STORAGE_KEY), false);
});
