import { lookAtRun } from "../../journeys/aira-run-views.mjs"

export default {
  name: "doom-agent-run-summary",
  design: "/screens/s42-07-editor-agent-summary",
  drive: (kit) => lookAtRun(kit, "summary"),
  aira: true,
}
