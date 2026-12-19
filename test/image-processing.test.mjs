import test from "node:test";
import assert from "node:assert/strict";

import {
  compressSquareImageFile,
  getCenteredSquareCrop
} from "../js/image-processing.mjs";

test("center-crops landscape images without changing aspect ratio", () => {
  assert.deepEqual(getCenteredSquareCrop(1600, 900), {
    x: 350,
    y: 0,
    size: 900
  });
});

test("center-crops portrait images without changing aspect ratio", () => {
  assert.deepEqual(getCenteredSquareCrop(900, 1600), {
    x: 0,
    y: 350,
    size: 900
  });
});

test("keeps square images uncropped and rejects invalid dimensions", () => {
  assert.deepEqual(getCenteredSquareCrop(800, 800), {
    x: 0,
    y: 0,
    size: 800
  });
  assert.throws(() => getCenteredSquareCrop(0, 800), RangeError);
});

test("crops and compresses a landscape image to a bounded square", async () => {
  const previousFileReader = globalThis.FileReader;
  const previousImage = globalThis.Image;
  const previousDocument = globalThis.document;
  let drawArgs;
  let compressionArgs;

  globalThis.FileReader = class {
    readAsDataURL() {
      this.result = "data:image/test";
      this.onload();
    }
  };
  globalThis.Image = class {
    naturalWidth = 1600;
    naturalHeight = 900;
    set src(value) {
      this.onload();
    }
  };
  globalThis.document = {
    createElement() {
      return {
        getContext: () => ({
          drawImage: (...args) => {
            drawArgs = args;
          }
        }),
        toDataURL: (...args) => {
          compressionArgs = args;
          return "data:image/jpeg;base64,processed";
        }
      };
    }
  };

  try {
    const result = await compressSquareImageFile({}, 400, 0.75);
    assert.equal(result, "data:image/jpeg;base64,processed");
    assert.deepEqual(drawArgs.slice(1), [350, 0, 900, 900, 0, 0, 400, 400]);
    assert.deepEqual(compressionArgs, ["image/jpeg", 0.75]);
  } finally {
    globalThis.FileReader = previousFileReader;
    globalThis.Image = previousImage;
    globalThis.document = previousDocument;
  }
});
