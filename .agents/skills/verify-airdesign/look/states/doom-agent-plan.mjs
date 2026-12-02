import { lookAtRun } from "../../journeys/aira-run-views.mjs"

export default {
  name: "doom-agent-plan",
  design: "/screens/s42-05-editor-agent-outline",
  drive: (kit) => lookAtRun(kit, "outline"),
  aira: true,
}
