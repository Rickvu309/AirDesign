import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"
import { apiExample } from "./testing/measure.js"

const { theme } = styles[0]!
const format = formats[0]!
const draw = (props: object = {}) => block("api-example", props, { theme, size: format.size })

it("puts a request and its response in equal code regions", () => {
  const layers = layersOf("api-example", theme, format)
  const named = (name: string) => layers.find((layer) => layer.name === name)
  expect(named("Request heading")?.chars).toBe("POST /v1/shipping-quotes")
  expect(named("Response heading")?.chars).toBe("200 OK")
  expect(named("Request code")!.box.x).toBeLessThan(named("Response code")!.box.x)
  expect(apiExample["api-example-code-width-balance"](layers)).toEqual([100])
  expect(named("Request note")?.parent).toBe(named("Request code line 3")?.id)
  expect(named("Request note")?.chars).toBe("Optional. Use standard or express. Defaults to standard.")
  expect(named("Response note")?.parent).toBe(named("Response code line 5")?.id)
  expect(named("Response note")?.chars).toBe("Counts business days")
  expect(named("Request code line 2 text")?.chars).toBe('  "weightGrams": 750,')
  expect(named("Response code line 2 text")?.chars).toBe('  "weightGrams": 750,')
})

it("draws a bodiless exchange or up to fourteen code lines on each side", () => {
  expect(() => draw({ request: "", response: "", status: "204 No Content" })).not.toThrow()
  const body = JSON.stringify(
    Array.from({ length: 12 }, () => "standard"),
    null,
    2,
  )
  expect(() => draw({ request: body, response: body, requestField: "", responseField: "" })).not.toThrow()
  expect(() => draw({ response: body.replace("\n]", ',\n  "extra"\n]') })).toThrow(/response.*one pair per operation/i)
  expect(() => draw({ path: "/quotes\n/shipments" })).toThrow(/path.*one pair per operation/i)
  expect(() => draw({ status: "404 Not Found", responseNote: "" })).toThrow(/responseNote.*status/i)
  expect(() => draw({ requestField: "weight" })).toThrow(/requestField.*request body/i)
})
