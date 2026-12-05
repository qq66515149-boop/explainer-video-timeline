import type { TimelineIssue } from "./types.js";

export class TimelineValidationError extends Error {
  readonly issues: readonly TimelineIssue[];

  constructor(issues: readonly TimelineIssue[]) {
    const shown = issues.slice(0, 12);
    const lines = shown.map(
      (item) => `- ${item.path || "/"} ${item.message} [${item.code}]`,
    );
    const extra =
      issues.length > shown.length
        ? `\n- … ${issues.length - shown.length} more`
        : "";
    const noun = issues.length === 1 ? "issue" : "issues";
    super(`Invalid timeline (${issues.length} ${noun}):\n${lines.join("\n")}${extra}`);
    this.name = "TimelineValidationError";
    this.issues = Object.freeze([...issues]);
  }
}
