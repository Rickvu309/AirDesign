import { expect, it } from "vitest"
import { creatorAt, templateAt, templatePaths } from "@/templates/template-routes"

it("reads a template id and a creator handle from their addresses, and nothing else", () => {
  expect(templateAt(templatePaths.template("t4ef0b1b647df1f00"))).toBe("t4ef0b1b647df1f00")
  expect(templateAt("/t/")).toBeUndefined()
  expect(templateAt("/t/a.b")).toBeUndefined()
  expect(templateAt("/t/a/b")).toBeUndefined()
  expect(creatorAt(templatePaths.creator("ada-lovelace"))).toBe("ada-lovelace")
  expect(creatorAt("/u/Ada")).toBeUndefined()
  expect(creatorAt("/u/-ada")).toBeUndefined()
  expect(creatorAt(`/u/${"a".repeat(41)}`)).toBeUndefined()
})
