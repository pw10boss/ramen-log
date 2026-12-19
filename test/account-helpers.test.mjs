import test from "node:test";
import assert from "node:assert/strict";

import {
  findUserByName,
  isValidNewUsername
} from "../js/account-helpers.mjs";

const normalize = (name) => String(name ?? "").trim();

test("new usernames accept only ASCII letters and digits", () => {
  assert.equal(isValidNewUsername("Ramen01"), true);
  assert.equal(isValidNewUsername("ramen_user"), false);
  assert.equal(isValidNewUsername("ラーメン"), false);
  assert.equal(isValidNewUsername("name 1"), false);
});

test("account lookup is case-insensitive", () => {
  const users = [{ name: "Ramen01" }];
  assert.equal(findUserByName(users, "ramen01", normalize), users[0]);
});
