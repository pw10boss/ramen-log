import test from "node:test";
import assert from "node:assert/strict";

import { getFirestoreSaveErrorMessage } from "../js/save-errors.mjs";

test("reports Firestore quota exhaustion", () => {
  const message = getFirestoreSaveErrorMessage({
    code: "firestore/resource-exhausted",
    message: "Quota exceeded"
  });

  assert.match(message, /利用上限/);
  assert.match(message, /入力内容は保持/);
});

test("reports oversized Firestore documents", () => {
  const message = getFirestoreSaveErrorMessage({
    code: "invalid-argument",
    message: "The value of property photo is longer than 1048487 bytes"
  });

  assert.match(message, /サイズ上限/);
  assert.match(message, /写真を外すか小さく/);
});

test("does not label unrelated failures as quota errors", () => {
  const message = getFirestoreSaveErrorMessage({
    code: "unavailable",
    message: "Network unavailable"
  });

  assert.match(message, /通信状況/);
  assert.doesNotMatch(message, /利用上限/);
});
