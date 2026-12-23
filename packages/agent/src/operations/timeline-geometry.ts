import { told } from "../answer.js"
import { defineOperation } from "../operation.js"
import { readTimeline, TimelineFault } from "../timeline/timeline-input.js"
import { layTimeline } from "../timeline/timeline-layout.js"

export const timelineGeometry = defineOperation({
  name: "timelineGeometry",
  readsNoDeck: true,
  fields: ["box", "lanes", "spans", "moments", "messages", "zoom", "ticks", "tick", "bar"],
  example:
    'timelineGeometry({ box: { x: 380, y: 240, w: 1480, h: 700 }, lanes: ["App", "Kitchen"], moments: [{ id: "order", lane: "App", at: 0, label: { w: 90, h: 30 } }], spans: [{ id: "cook", lane: "Kitchen", from: 0, to: 17, label: { w: 120, h: 30 } }], messages: [{ from: "order", to: "cook", at: 0 }] })',
  run: (at, fields) => {
    try {
      return layTimeline(readTimeline(fields))
    } catch (thrown) {
      if (!(thrown instanceof TimelineFault)) throw thrown
      return at.refuse(told(false, { ok: false, refusal: "field", field: thrown.field, note: thrown.message }))
    }
  },
})
