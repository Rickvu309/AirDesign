import { expect, it } from "vitest"
import { deckRoutes } from "@airdesign/catalog"
import { routes } from "./server.js"

it("serves every catalog deck route once", () => {
  for (const route of Object.values(deckRoutes)) {
    expect(routes.filter((served) => served.path === route.path)).toEqual([
      expect.objectContaining({ method: "POST", serve: expect.any(Function) }),
    ])
  }
})
