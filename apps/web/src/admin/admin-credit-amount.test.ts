import { describe, expect, it } from "vitest"
import { centsField, creditNote, creditPresets, readCents } from "./admin-credit-amount"

describe("credit amounts an admin types", () => {
  it("offers $5, $10, $25 and $50 and shows each in the field as dollars", () => {
    expect(creditPresets.map(centsField)).toEqual(["5.00", "10.00", "25.00", "50.00"])
    expect(creditPresets.map((cents) => readCents(centsField(cents)))).toEqual([...creditPresets])
  })

  it("reads dollars with or without a sign, spaces or cents", () => {
    expect(readCents("10")).toBe(1000)
    expect(readCents("$10")).toBe(1000)
    expect(readCents(" $ 12.5 ")).toBe(1250)
    expect(readCents("12.")).toBe(1200)
    expect(readCents("0.01")).toBe(1)
    expect(readCents("100.00")).toBe(10_000)
  })

  it("refuses nothing, zero, more than $100, a fraction of a cent and words", () => {
    for (const text of ["", "0", "0.00", "100.01", "250", "1.005", "-5", "ten", "1,000", "5e2", "$"])
      expect(readCents(text)).toBeUndefined()
  })

  it("keeps a note trimmed, drops an empty one and refuses one over 140 characters", () => {
    expect(creditNote("  Thanks for testing  ")).toBe("Thanks for testing")
    expect(creditNote("   ")).toBeUndefined()
    expect(creditNote("a".repeat(140))).toBe("a".repeat(140))
    expect(creditNote("a".repeat(141))).toBeUndefined()
  })
})
