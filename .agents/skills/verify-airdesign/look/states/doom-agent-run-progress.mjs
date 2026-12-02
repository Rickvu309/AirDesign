import { lookAtRun } from "../../journeys/aira-run-views.mjs"

export default {
  name: "doom-agent-run-progress",
  design: "/screens/s42-06-editor-agent-progress",
  drive: (kit) => lookAtRun(kit, "progress"),
  aira: true,
}
