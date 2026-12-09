import { expect, it } from "vitest"
import { newerBuild, reloadStamp } from "./reload-stamp.js"

it("calls a build newer only when its stamp is a whole number above this code's", () => {
  expect(newerBuild(String(reloadStamp + 1))).toBe(true)
  expect(newerBuild(String(reloadStamp + 2))).toBe(true)
  expect(newerBuild(String(reloadStamp))).toBe(false)
  expect(newerBuild(String(reloadStamp - 1))).toBe(false)
  expect(newerBuild(null)).toBe(false)
  for (const odd of ["", "2.5", "-3", "1e3", " 9", "9999999", "two"]) expect(newerBuild(odd)).toBe(false)
})
