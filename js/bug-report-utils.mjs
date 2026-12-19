export const BUG_REPORT_STATUSES = [
  { value: "new", label: "未確認" },
  { value: "in_progress", label: "対応中" },
  { value: "resolved", label: "解決済み" }
];

export function canManageBugReports(activeUserName, masterName) {
  return activeUserName === masterName;
}

export function sortBugReportsByDate(reports) {
  return [...reports].sort((a, b) => (b.reportedAt || 0) - (a.reportedAt || 0));
}
