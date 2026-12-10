import { expect, it } from "vitest"

import { printsOtherNumber } from "./stale-numbers.js"

it.each([
  ["431 tỷ", "431"],
  ["1,350", "1.35K"],
  ["1.4K", "1,350"],
  ["45%", "0.45"],
  ["Growth +7%", "Growth +6.9%"],
  ["Q4 26: 59 tỷ", "59"],
  ["431 (+12% on plan)", "431"],
  ["n/a", "431"],
  ["1.350", "1,350"],
  ["$59M", "59"],
])("reads %j as printing the number in %j", (kept, data) => {
  expect(printsOtherNumber(kept, data)).toBe(false)
})

it.each([
  ["431 tỷ", "455"],
  ["440", "431"],
  ["1.4K", "1,250"],
  ["45%", "0.52"],
  ["Tăng trưởng +70%", "+64%"],
  ["-5", "5"],
  ["$64M", "59"],
])("reads %j as printing another number than %j", (kept, data) => {
  expect(printsOtherNumber(kept, data)).toBe(true)
})
