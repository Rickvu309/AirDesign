import type { IncomingHttpHeaders } from "node:http"

import { countryHeader, forwardSecretHeader } from "@airdesign/catalog"
import fc from "fast-check"
import { expect, it } from "vitest"

import { filterForwardedHeaders } from "./forward-secret.js"

const visitor = [countryHeader, "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "forwarded"]
const plain = ["host", "content-type", "cookie", "user-agent", "x-request-id"]

const headerValue = fc.oneof(fc.string(), fc.array(fc.string(), { minLength: 1, maxLength: 2 }))

const headers = fc.record(
  Object.fromEntries([...visitor, ...plain].map((name) => [name, headerValue])) as Record<
    string,
    fc.Arbitrary<string | string[]>
  >,
  { requiredKeys: [] },
)

const configured = fc.option(fc.string({ minLength: 1 }), { nil: undefined })

function givenFor(secret: string | undefined): fc.Arbitrary<string | string[] | undefined> {
  const known = secret ?? "unset"
  return fc.oneof(
    fc.constant(undefined),
    fc.constant(known),
    fc.constant<string[]>([known]),
    fc.constant(`${known} `),
    fc.constant(known.slice(0, -1)),
    fc.constant(known.toUpperCase()),
    fc.string(),
  )
}

it("keeps visitor headers only when the forward secret matches, and always drops the secret itself", () => {
  fc.assert(
    fc.property(
      configured.chain((secret) => fc.tuple(fc.constant(secret), givenFor(secret), headers)),
      ([secret, given, before]) => {
        const after: IncomingHttpHeaders = {
          ...before,
          ...(given === undefined ? {} : { [forwardSecretHeader]: given }),
        }
        filterForwardedHeaders(after, secret)
        expect(forwardSecretHeader in after).toBe(false)
        for (const name of plain) expect(after[name]).toEqual(before[name])
        const trusted = secret === undefined || given === secret
        for (const name of visitor) expect(after[name]).toEqual(trusted ? before[name] : undefined)
      },
    ),
    { numRuns: 500 },
  )
})
