import test from "node:test";
import assert from "node:assert/strict";

globalThis.localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {}
};

const { getEntryPhotos } = await import("../js/state.js");

test("reads new multiple-photo records", () => {
  assert.deepEqual(getEntryPhotos({ photos: ["first", "second"] }), ["first", "second"]);
});

test("reads legacy single-photo records", () => {
  assert.deepEqual(getEntryPhotos({ photo: "legacy" }), ["legacy"]);
});

test("ignores empty photo values", () => {
  assert.deepEqual(getEntryPhotos({ photos: ["first", "", null] }), ["first"]);
  assert.deepEqual(getEntryPhotos({ photos: [], photo: "" }), []);
});
