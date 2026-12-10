import { same } from "../shared/same.mjs"
import { partReport } from "./part-report.mjs"

same(
  "a job names each part it ran and how it ended, and skips the ones it did not run",
  partReport({ PART: "scripts", CHECKED: "success", PDF: "failure", FINDINGS: "skipped", MUTATION: "" }),
  { lines: ["scripts: success", "pdf: failure"], errors: [] },
)
same(
  "a folded part that blocks nothing still reports its failure by its own name",
  partReport({ PART: "source", CHECKED: "success", MUTATION: "failure" }).errors,
  ["::error title=mutation::mutation failed. It blocks nothing in ci; its step above in this job says why."],
)
same(
  "design-findings reports its failure as design-findings",
  partReport({ PART: "design", CHECKED: "failure", FINDINGS: "failure" }),
  {
    lines: ["design: failure", "design-findings: failure"],
    errors: [
      "::error title=design-findings::design-findings failed. It blocks nothing in ci; its step above in this job says why.",
    ],
  },
)
console.log("part-report: all assertions passed")
