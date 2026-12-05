import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { doomRefusals, doomRoutes } from "./doom-wire.js"

describe("the refusals the client reads", () => {
  it("name every refusal doom or the API can give as itself", () => {
    for (const refused of doom.refusalKinds)
      expect(doomRoutes.edit.result({ ok: false, refusal: "edit", refused })).toEqual({
        ok: false,
        refusal: "edit",
        refused,
      })
    for (const refusal of doomRefusals)
      expect(doomRoutes.edit.result({ ok: false, refusal })).toEqual({ ok: false, refusal })
  })
})
