import { randomBytes } from "node:crypto"
import fc from "fast-check"
import { afterAll, beforeAll, expect, it } from "vitest"

import { postgresInfo } from "./testing/harness.js"
import { openPool } from "./platform/pool.js"
import type { Mail } from "./platform/mail.js"
import { acceptCode, acceptLink, issueMail } from "./account/account.js"
import { readSignInMail } from "./account/testing/read-sign-in-mail.js"

type Step =
  | { readonly kind: "send"; readonly fails: boolean }
  | { readonly kind: "code" | "link"; readonly which: "newest" | "older" | "wrong" }
  | { readonly kind: "wait"; readonly minutes: number }

const step: fc.Arbitrary<Step> = fc.oneof(
  { weight: 3, arbitrary: fc.record({ kind: fc.constant("send" as const), fails: fc.boolean() }) },
  {
    weight: 4,
    arbitrary: fc.record({
      kind: fc.constantFrom("code" as const, "link" as const),
      which: fc.constantFrom("newest" as const, "older" as const, "wrong" as const),
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({ kind: fc.constant("wait" as const), minutes: fc.constantFrom(1, 5, 14, 15, 16) }),
  },
)

type Sent = { readonly code: string; readonly token: string; readonly at: number }
type Live = Sent & { readonly misses: number }

let pool = openPool("postgres://unused")

beforeAll(async () => {
  const info = await postgresInfo()
  await pool.end()
  pool = openPool(info.session, "sign-in-property")
})

afterAll(async () => {
  await pool.end()
})

it("keeps the sign-in rules for any run of mails, failed mails, guesses, links and waiting", async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 40 }), async (steps) => {
      const email = `rules${randomBytes(5).toString("hex")}@example.com`
      const browser = randomBytes(32).toString("base64url")
      let now = 0
      const reserved: number[] = []
      const delivered: Sent[] = []
      let live: Live | undefined
      for (const each of steps) {
        if (each.kind === "wait") {
          now += each.minutes
          for (const table of ["session.sent", "session.code"])
            await pool.query(`update ${table} set issued = issued - make_interval(mins => $2) where email = $1`, [
              email,
              each.minutes,
            ])
          continue
        }
        if (each.kind === "send") {
          const mails: Mail[] = []
          const roomy = reserved.filter((at) => now - at < 15).length < 5
          const ask = { email, browser, source: undefined, first: false }
          const sent = issueMail(pool, ask, "https://app.example", async (mail) => {
            if (each.fails) throw new Error("mail down")
            mails.push(mail)
          })
          if (roomy && each.fails) await expect(sent).rejects.toThrow("mail down")
          else await sent
          expect(mails.length).toBe(roomy && !each.fails ? 1 : 0)
          if (mails[0] === undefined) continue
          reserved.push(now)
          const { code, link } = readSignInMail(mails[0].text)
          const token = new URL(link).searchParams.get("token") ?? ""
          delivered.push({ code, token, at: now })
          live = { code, token, at: now, misses: live?.misses ?? 0 }
          continue
        }
        const older = delivered.at(-2)
        const pick = each.which === "newest" ? delivered.at(-1) : each.which === "older" ? older : undefined
        if (each.kind === "code") {
          const code = pick?.code ?? "000000"
          const works = live !== undefined && code === live.code && live.misses < 10 && now - live.at < 15
          const accepted = await acceptCode(pool, { email, code, browser })
          expect(accepted?.email).toBe(works ? email : undefined)
          live = works ? undefined : live === undefined ? undefined : { ...live, misses: live.misses + 1 }
        } else {
          const token = pick?.token ?? "no-such-token"
          const works = live !== undefined && token === live.token && now - live.at < 15
          const accepted = await acceptLink(pool, { link: token, browser })
          expect(accepted === "elsewhere" ? undefined : accepted?.email).toBe(works ? email : undefined)
          if (works) live = undefined
        }
      }
    }),
    {
      numRuns: 25,
      examples: [
        [
          [
            { kind: "send", fails: true },
            { kind: "send", fails: true },
            ...Array.from({ length: 4 }, () => ({ kind: "send", fails: false }) as Step),
            { kind: "code", which: "newest" },
          ],
        ],
        [
          [
            { kind: "send", fails: false },
            ...Array.from({ length: 10 }, () => ({ kind: "code", which: "wrong" }) as Step),
            { kind: "code", which: "newest" },
          ],
        ],
        [
          [
            { kind: "send", fails: false },
            { kind: "send", fails: false },
            { kind: "code", which: "older" },
            { kind: "link", which: "older" },
            { kind: "link", which: "newest" },
          ],
        ],
        [
          [
            ...Array.from({ length: 6 }, () => ({ kind: "send", fails: false }) as Step),
            { kind: "wait", minutes: 15 },
            { kind: "send", fails: false },
          ],
        ],
      ],
    },
  )
}, 120_000)
