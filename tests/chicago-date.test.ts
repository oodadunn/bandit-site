import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { todayInChicago } from "../lib/chicago-date";

describe("America/Chicago calendar date", () => {
  it("keeps the previous Central date during a UTC evening", () => {
    assert.equal(todayInChicago(new Date("2027-01-05T05:30:00.000Z")), "2027-01-04");
  });

  it("rolls to the next Central date after midnight in Chicago", () => {
    assert.equal(todayInChicago(new Date("2027-01-05T06:30:00.000Z")), "2027-01-05");
  });
});
