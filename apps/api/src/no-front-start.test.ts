import { randomBytes } from "node:crypto"
import { mkdtempSync, rmSync } from "node:fs"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import path from "node:path"

import { airaRoutes, countryHeader, forwardSecretHeader, signInRoutes, visitorAddressHeader } from "@airdesign/catalog"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { browser, postgresInfo } from "./testing/harness.js"
import { readSignInMail } from "./account/testing/read-sign-in-mail.js"
import { noFrontLine } from "./platform/start-settings.js"
import { startApi, type Started } from "./start-api.js"

describe("an API started with the country check on and no FORWARD_SECRET", () => {
  let started: Started | undefined
  let base = ""
  let folder = ""
  const lines: { readonly stream: string; readonly line: string }[] = []

  beforeAll(async () => {
    const info = await postgresInfo()
    folder = mkdtempSync(path.join(tmpdir(), "no-front-files-"))
    const answer = startApi(
      {
        SESSION_DATABASE_URL: info.session,
        DECK_DATABASE_URL: info.deck,
        LISTEN_DATABASE_URL: info.listen,
        FILES_FOLDER: folder,
        FONT_LIBRARY: "off",
        AIRA_ANTHROPIC_KEY: "test-key-not-real",
        AIRA_USER_SECRET: "test-user-secret-not-real-0123456789abcdef",
      },
      (stream, line) => lines.push({ stream, line }),
    )
    if ("refusal" in answer) throw new Error(answer.refusal)
    started = answer
    await new Promise<void>((resolve) => answer.server.listen(0, "127.0.0.1", resolve))
    base = `http://127.0.0.1:${String((answer.server.address() as AddressInfo).port)}`
  })

  afterAll(async () => {
    await started?.stop()
    rmSync(folder, { recursive: true, force: true })
  })

  it("starts, says so in its log, and believes no forwarded country or address", async () => {
    expect(lines).toContainEqual({ stream: "stderr", line: noFrontLine })
    const email = `nofront${randomBytes(4).toString("hex")}@example.com`
    const person = browser()
    await person.ask(base, "POST", signInRoutes.email.path, { email })
    const logged = lines.findLast(({ line }) => line.includes(`this mail to ${email} is shown here`))?.line ?? ""
    const { code } = readSignInMail(logged.slice(logged.indexOf("\n") + 1))
    const signed = await person.ask(base, "POST", signInRoutes.code.path, { email, code })
    expect(signed.status).toBe(200)
    const forged = {
      [countryHeader]: "US",
      [forwardSecretHeader]: "forged-not-the-secret",
      [visitorAddressHeader]: "198.51.100.7",
    }
    for (const headers of [forged, { [countryHeader]: "US" }]) {
      const usage = await person.ask(base, airaRoutes.usage.method, airaRoutes.usage.path, {}, headers)
      expect(usage.json).toMatchObject({ ok: true, countryCheck: true, available: false, frontVouched: false })
    }
  })
})
