import { readSessionCookie, sessionCookieName, storableText } from "@airdesign/catalog"
import fc from "fast-check"
import { expect, it } from "vitest"

import { sessionCookie } from "./session-cookie.js"

const pairOf = (header: string) => header.split(";")[0]!

const otherName = fc.constantFrom(
  "theme",
  "airdesign.account",
  `${sessionCookieName}x`,
  `x${sessionCookieName}`,
  sessionCookieName.toUpperCase(),
  "",
)

const rawValue = fc.oneof(
  fc.string(),
  fc.string({ unit: fc.constantFrom("%", "z", "0", "e", "\0", "=", " ", "é") }),
  fc.constantFrom("%", "%zz", "%E0%A4%A", "%00", "abc%", "%%41", "\0", ""),
)

const otherPair = fc.tuple(otherName, rawValue).map(([name, value]) => `${name}=${value}`)

const token = fc.string({ minLength: 1 }).filter(storableText)

const spaced = (pairs: readonly string[], gaps: readonly string[]) =>
  pairs.map((pair, at) => `${gaps[at] ?? ""}${pair}`).join(";")

it("reads any cookie header without failing, takes only a stored token, and gives back every token it wrote", () => {
  fc.assert(
    fc.property(
      fc.array(otherPair, { maxLength: 5 }),
      fc.option(rawValue, { nil: undefined }),
      fc.array(fc.constantFrom("", " ", "  "), { maxLength: 7 }),
      (others, session, gaps) => {
        const pairs = session === undefined ? others : [...others, `${sessionCookieName}=${session}`]
        const header = spaced(pairs, gaps)
        let read: string | undefined
        expect(() => {
          read = readSessionCookie(header)
        }).not.toThrow()
        if (read === undefined) return
        expect(read.length).toBeGreaterThan(0)
        expect(storableText(read)).toBe(true)
        expect(pairs.some((pair) => pair.startsWith(`${sessionCookieName}=`))).toBe(true)
      },
    ),
    { numRuns: 400 },
  )
  fc.assert(
    fc.property(fc.array(otherPair, { maxLength: 4 }), token, fc.nat(4), (others, written, at) => {
      const plain = others.filter((pair) => !pair.startsWith(`${sessionCookieName}=`))
      const pairs = [...plain.slice(0, at), pairOf(sessionCookie(written)), ...plain.slice(at)]
      expect(
        readSessionCookie(
          spaced(
            pairs,
            pairs.map(() => " "),
          ),
        ),
      ).toBe(written)
    }),
    { numRuns: 300 },
  )
})
