import { adminAskFields, readAdminAgentAsk } from "@airdesign/catalog"

import { refused } from "../answer.js"
import { defineAccountOperation } from "../operation.js"

const noOne = "No account has that email. Read view people for the emails."

export const admin = defineAccountOperation({
  name: "admin",
  fields: adminAskFields,
  deck: "optional",
  needs: "admin",
  guide: "admin",
  example: 'admin({ view: "overview" })',
  run: async (at, fields) => {
    const read = readAdminAgentAsk(fields)
    if (!read.ok) {
      const { ok: _ok, refusal, ...detail } = read
      return at.refuse(refused(refusal, detail))
    }
    if (at.host.admin === undefined) return at.refuse(refused("store"))
    const answer = await at.host.admin(read.ask)
    if (answer !== "not-found") return answer
    return at.refuse(read.ask.view === "person" ? refused("field", { field: "email", note: noOne }) : refused("store"))
  },
})
