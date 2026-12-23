import { refused } from "../answer.js"
import { FlowFault, readFlow } from "../flow-input.js"
import { drawFlow } from "../flow-layout.js"
import { defineOperation } from "../operation.js"

export const flowGeometry = defineOperation({
  name: "flowGeometry",
  readsNoDeck: true,
  fields: ["box", "stages", "flows", "scale"],
  example:
    'flowGeometry({ box: { x: 96, y: 300, w: 1728, h: 600 }, stages: [{ name: "Start" }, { name: "Done" }], flows: [{ from: "Start", to: "Done", amount: 640 }, { from: "Start", amount: 360 }] })',
  run: (at, { box, stages, flows, scale }) => {
    try {
      return drawFlow(readFlow({ box, stages, flows, scale }))
    } catch (caught) {
      if (caught instanceof FlowFault) return at.refuse(refused("field", { field: caught.field, note: caught.message }))
      throw caught
    }
  },
})
