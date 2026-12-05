import fc from "fast-check"
import { expect, it } from "vitest"
import { appDestination, safeNextPath } from "./app-destination"

const app = "https://studio.example.test"
const prefixes = [
  "",
  "/",
  "//",
  "///",
  "/\\",
  "\\",
  "javascript:",
  "data:",
  "https:",
  "%2f",
  "/%2f",
  "/\t/",
  " /",
  "/./",
  "/../",
]
const junk = fc.stringMatching(/^[\s\S]{0,24}$/)
const next = fc.oneof(
  fc.webPath(),
  fc.webUrl({ withQueryParameters: true, withFragments: true }),
  fc.tuple(fc.constantFrom(...prefixes), fc.oneof(fc.webPath(), fc.domain(), junk)).map(([head, tail]) => head + tail),
  junk,
)

it("sends every next value to a path on the app's own host and nowhere else", () => {
  fc.assert(
    fc.property(next, (value) => {
      const path = safeNextPath(value)
      expect(path.startsWith("/")).toBe(true)
      expect(path.startsWith("//")).toBe(false)
      expect(path).not.toMatch(/[\\\u0000-\u001f\u007f]/)
      const sent = new URL(appDestination(app, value))
      expect(sent.origin).toBe(app)
      expect(safeNextPath(path)).toBe(path)
    }),
    { numRuns: 400 },
  )
})

it("keeps a plain path and query on the app's host as they were", () => {
  fc.assert(
    fc.property(fc.webPath(), fc.webQueryParameters(), (path, query) => {
      const value = `/${path.replace(/^\/+/, "")}${query === "" ? "" : `?${query}`}`
      const kept = new URL(value, app)
      expect(safeNextPath(value)).toBe(kept.pathname.startsWith("//") ? "/" : `${kept.pathname}${kept.search}`)
    }),
    { numRuns: 200 },
  )
})
