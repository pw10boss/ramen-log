import test from "node:test";
import assert from "node:assert/strict";

import {
  BUG_REPORT_STATUSES,
  canManageBugReports,
  sortBugReportsByDate
} from "../js/bug-report-utils.mjs";

test("orders reports newest first", () => {
  const reports = [
    { id: "older", reportedAt: 10 },
    { id: "newer", reportedAt: 30 },
    { id: "middle", reportedAt: 20 }
  ];

  assert.deepEqual(
    sortBugReportsByDate(reports).map((report) => report.id),
    ["newer", "middle", "older"]
  );
  assert.equal(reports[0].id, "older");
});

test("only ADMIN can manage report statuses", () => {
  assert.equal(canManageBugReports("ADMIN", "ADMIN"), true);
  assert.equal(canManageBugReports("guest", "ADMIN"), false);
});

test("exposes the supported report workflow statuses", () => {
  assert.deepEqual(
    BUG_REPORT_STATUSES.map((status) => status.value),
    ["new", "in_progress", "resolved"]
  );
});
