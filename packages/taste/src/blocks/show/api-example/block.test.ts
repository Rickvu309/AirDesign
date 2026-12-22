import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"
import { drawnWith, noted } from "../../../testing/noted.js"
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
  expect(() => draw({ response: body.replace("\n]", ',\n  "extra"\n]'), responseField: "" })).toThrow(
    /needs \d+ px of height.*one pair per operation/i,
  )
  expect(() => draw({ path: "/quotes\n/shipments" })).toThrow(/path.*one pair per operation/i)
  expect(() => draw({ status: "OK" })).toThrow(/status.*code/i)
  expect(() => draw({ requestField: "weight" })).toThrow(/requestField.*request body/i)
})

it("notes a base URL, a bare status, an unexplained error and uneven indentation, and draws them", () => {
  expect(noted("api-example", { path: "https://api.example.com/v1/quotes" })).toEqual(
    drawnWith(["path", "block-form", "first slash"]),
  )
  expect(noted("api-example", { status: "200" })).toEqual(drawnWith(["status", "block-form", "200 OK"]))
  expect(noted("api-example", { status: "404 Not Found", responseNote: "" })).toEqual(
    drawnWith(["responseNote", "block-form", "Say what 404 Not Found means"]),
  )
  expect(noted("api-example", { request: '{\n   "service": "standard"\n}' })).toEqual(
    drawnWith(["request", "block-form", "two spaces"]),
  )
})
