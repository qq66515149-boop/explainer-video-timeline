import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatTimecode,
  framesToSeconds,
  rangeContainsFrame,
  rangesOverlap,
} from "../src/index.js";

describe("half-open frames", () => {
  it("treats ranges that only touch at an endpoint as disjoint", () => {
    assert.equal(rangesOverlap({ start: 0, end: 10 }, { start: 10, end: 20 }), false);
    assert.equal(rangesOverlap({ start: 0, end: 10 }, { start: 9, end: 12 }), true);
    assert.equal(rangesOverlap({ start: 0, end: 10 }, { start: 0, end: 10 }), true);
  });

  it("treats an empty range as overlapping nothing", () => {
    assert.equal(rangesOverlap({ start: 5, end: 5 }, { start: 0, end: 10 }), false);
    assert.equal(rangesOverlap({ start: 0, end: 0 }, { start: 0, end: 0 }), false);
    assert.equal(rangeContainsFrame({ start: 5, end: 5 }, 5), false);
  });

  it("includes the start frame and excludes the end frame", () => {
    assert.equal(rangeContainsFrame({ start: 0, end: 10 }, 0), true);
    assert.equal(rangeContainsFrame({ start: 0, end: 10 }, 9), true);
    assert.equal(rangeContainsFrame({ start: 0, end: 10 }, 10), false);
    assert.equal(rangeContainsFrame({ start: 0, end: 10 }, 10.5), false);
    assert.equal(rangeContainsFrame({ start: 0, end: 10 }, -1), false);
  });
});

describe("clock conversion", () => {
  it("derives seconds and timecode from integer frames", () => {
    assert.equal(framesToSeconds(90, 30), 3);
    assert.equal(formatTimecode(0, 30), "00:00:00:00");
    assert.equal(formatTimecode(30, 30), "00:00:01:00");
    assert.equal(formatTimecode(36, 30), "00:00:01:06");
    assert.equal(formatTimecode(90, 24), "00:00:03:18");
    assert.equal(formatTimecode(1, 1), "00:00:01:00");
  });

  it("rejects fractional fps and fractional frames", () => {
    assert.throws(() => framesToSeconds(1, 29.97), RangeError);
    assert.throws(() => formatTimecode(1.5, 30), RangeError);
    assert.throws(() => formatTimecode(-1, 30), RangeError);
  });
});
