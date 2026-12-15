import { floorPlan as draw } from "@airdesign/taste"
import { told } from "../answer.js"
import { defineOperation } from "../operation.js"

export const floorPlan = defineOperation({
  name: "floorPlan",
  readsNoDeck: true,
  guide: "plan",
  fields: ["rooms", "camera", "north", "lot", "clearArea", "street", "party"],
  example: 'floorPlan({rooms:[{name:"Hall",outline:[[0,0],[0,3],[4,3],[4,0]]}]}).areas',
  run: (at, fields) => {
    const result = draw(fields)
    if ("note" in result) return at.refuse(told(false, { ok: false, refusal: "field", ...result }))
    return result
  },
})
