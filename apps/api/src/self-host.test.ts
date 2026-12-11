import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

import { productVersion } from "@airdesign/catalog"
import { afterAll, describe, expect, it } from "vitest"
import { parse } from "yaml"

import type { IncomingMessage } from "node:http"

import {
  machineAddresses,
  peerHeaders,
  selfHostEnvironment,
  selfHostRefusal,
} from "./platform/self-host-environment.js"
import { readStartSettings } from "./platform/start-settings.js"
import { settings, type Setting } from "./platform/settings-table.js"
import { readyLines } from "./self-host-lines.js"
import { localAsk } from "./sign-in-link.js"

const folder = mkdtempSync(path.join(tmpdir(), "self-host-"))
const admin = "postgres://postgres@localhost/airdesign?host=/run/postgresql"
let counter = 0
const random = (bytes: number) => String(++counter).padStart(bytes * 2, "0")

afterAll(() => {
  rmSync(folder, { recursive: true, force: true })
})

describe("the container's settings", () => {
  it("gives each role a new password made from the admin address at every start", () => {
    const env = selfHostEnvironment(
      {
        ADMIN_DATABASE_URL: admin,
        FILES_FOLDER: path.join(folder, "a/files"),
        SESSION_DATABASE_URL: "postgres://x:y@z/w",
      },
      { random },
    )
    for (const role of ["session", "deck", "listen", "migrator"]) {
      const url = new URL(env[`${role.toUpperCase()}_DATABASE_URL`] ?? "")
      expect(url.username).toBe(role)
      expect(url.password).toMatch(/^[0-9]{48}$/)
      expect(url.searchParams.get("host")).toBe("/run/postgresql")
    }
    const again = selfHostEnvironment({ ADMIN_DATABASE_URL: admin, FILES_FOLDER: path.join(folder, "a/files") })
    expect(again.SESSION_DATABASE_URL).not.toBe(env.SESSION_DATABASE_URL)
  })

  it("makes the Aira user secret once, keeps it beside the files folder for the owner alone, and keeps an operator's own", () => {
    const files = path.join(folder, "b/files")
    const first = selfHostEnvironment({ ADMIN_DATABASE_URL: admin, FILES_FOLDER: files })
    const kept = path.join(folder, "b/aira-user-secret")
    expect(first.AIRA_USER_SECRET).toHaveLength(64)
    expect(readFileSync(kept, "utf8")).toBe(first.AIRA_USER_SECRET)
    expect(statSync(kept).mode & 0o777).toBe(0o600)
    expect(selfHostEnvironment({ ADMIN_DATABASE_URL: admin, FILES_FOLDER: files }).AIRA_USER_SECRET).toBe(
      first.AIRA_USER_SECRET,
    )
    const own = "o".repeat(40)
    expect(selfHostEnvironment({ FILES_FOLDER: files, AIRA_USER_SECRET: own }).AIRA_USER_SECRET).toBe(own)
  })

  it("turns Aira on with the operator's key alone", () => {
    const env = selfHostEnvironment({ ADMIN_DATABASE_URL: admin, FILES_FOLDER: path.join(folder, "c/files") })
    const read = readStartSettings({ ...env, AIRA_ANTHROPIC_KEY: "sk-ant-test" })
    expect("aira" in read && read.aira.on).toBe(true)
  })
})

describe("a start the container refuses before it reads the settings", () => {
  const container = { PATH: "/usr/local/bin", HOSTNAME: "a1b2c3", NODE_VERSION: "24.11.0", YARN_VERSION: "1.22.22" }
  const refused = (env: Record<string, string>) =>
    selfHostRefusal(
      selfHostEnvironment({ ...container, FILES_FOLDER: path.join(folder, "e/files"), ...env }, { random }),
    )?.refusal

  it("names the admin address a self-hoster sets when no database is given, not a role it makes", () => {
    expect(refused({})).toBe(
      "ADMIN_DATABASE_URL is missing: set it to a Postgres superuser address, such as postgres://postgres:password@localhost:5432/airdesign.",
    )
  })

  it("names a misspelled setting and the one it was meant to be", () => {
    expect(refused({ ADMIN_DATABASE_URL: admin, PUBLC_ORIGIN: "https://decks.example.com" })).toBe(
      "PUBLC_ORIGIN is not a setting AirDesign reads: rename it to PUBLIC_ORIGIN, or remove it.",
    )
    expect(refused({ ADMIN_DATABASE_URL: admin, SMTP_FORM: "a@example.com" })).toBe(
      "SMTP_FORM is not a setting AirDesign reads: rename it to SMTP_FROM, or remove it.",
    )
    expect(refused({ ADMIN_DATABASE_URL: admin, AIRA_KEY: "sk-ant-test" })).toBe(
      "AIRA_KEY is not a setting AirDesign reads: rename it to AIRA_ANTHROPIC_KEY, or remove it.",
    )
  })

  it("starts beside the platform's own variables and the Anthropic SDK's", () => {
    expect(
      refused({
        ADMIN_DATABASE_URL: admin,
        NODE_OPTIONS: "--max-old-space-size=512",
        ANTHROPIC_LOG: "debug",
        SENTRY_RELEASE: "1",
        RAILWAY_SERVICE_NAME: "api",
      }),
    ).toBeUndefined()
  })
})

describe("who gets the sign-in link inside the container", () => {
  const routeTable = [
    "Iface\tDestination\tGateway \tFlags\tRefCnt\tUse\tMetric\tMask\t\tMTU\tWindow\tIRTT",
    "eth0\t00000000\t010012AC\t0003\t0\t0\t0\t00000000\t0\t0\t0",
    "eth0\t000012AC\t00000000\t0001\t0\t0\t0\t0000FFFF\t0\t0\t0",
  ].join("\n")
  const machine = machineAddresses(routeTable)
  const asked = (peer: string) =>
    localAsk({ showSignInLink: true, publicOrigin: "http://localhost:3000" }, {
      headers: { host: "localhost:3000", ...peerHeaders(machine, "front-secret", peer) },
    } as IncomingMessage)

  it("reads this machine as loopback and the gateway Docker's published port comes through", () => {
    expect([...machine]).toEqual(["127.0.0.1", "::1", "172.18.0.1"])
  })

  it("reads this machine as local and a neighbour or a container that sends a local Host as not", () => {
    expect(asked("172.18.0.1")).toBe(true)
    expect(asked("::ffff:127.0.0.1")).toBe(true)
    expect(asked("192.168.1.20")).toBe(false)
    expect(asked("172.18.0.3")).toBe(false)
    expect(asked("")).toBe(false)
  })
})

describe("the start log", () => {
  const started = (extra: Record<string, string>) => {
    const read = readStartSettings({
      ...selfHostEnvironment({ ADMIN_DATABASE_URL: admin, FILES_FOLDER: path.join(folder, "d/files") }),
      ...extra,
    })
    if ("refusal" in read) throw new Error(read.refusal)
    return readyLines(read)
  }

  it("ends with the address and how sign-in works without mail, and says how to turn Aira on", () => {
    expect(started({})).toEqual([
      `AirDesign ${productVersion}`,
      "Aira is off: set AIRA_ANTHROPIC_KEY to your Anthropic key to turn it on.",
      "AirDesign is ready at http://localhost:3000. Sign in with any email address: no mail is sent, so the first account's link opens on the sign-in page, and every later link and code is printed here.",
    ])
  })

  it("ends with the address alone once mail is set and Aira has a key", () => {
    expect(
      started({
        PUBLIC_ORIGIN: "https://decks.example.com",
        SMTP_URL: "smtps://user:pass@mail.example.com:465",
        SMTP_FROM: "a@example.com",
        AIRA_ANTHROPIC_KEY: "sk-ant-test",
      }),
    ).toEqual([`AirDesign ${productVersion}`, "AirDesign is ready at https://decks.example.com."])
  })
})

describe("the compose file and the image", () => {
  const root = new URL("../../../", import.meta.url)
  const compose = parse(readFileSync(new URL("compose.yaml", root), "utf8")) as {
    services: Record<string, { ports?: string[]; environment?: Record<string, string>; command?: string[] }>
  }
  const dockerfile = readFileSync(new URL("self-host.Dockerfile", root), "utf8")

  it("publishes the app on this machine's loopback only, and Postgres nowhere", () => {
    expect(compose.services.app?.ports).toEqual(["127.0.0.1:${PORT:-3000}:${PORT:-3000}"])
    expect(compose.services.postgres?.ports).toBeUndefined()
    expect(compose.services.postgres?.command).toContain("listen_addresses=127.0.0.1")
  })

  it("starts through the self-host entry, which alone turns off the hosted service's limits", () => {
    expect(dockerfile).toMatch(/^CMD \[.*"dist\/self-host\.js".*\]$/m)
    const ownServer = settings.flatMap((each: Setting) => (each.ownServer === undefined ? [] : [each.name]))
    expect(ownServer.length).toBeGreaterThan(0)
    expect(Object.keys(compose.services.app?.environment ?? {}).filter((name) => ownServer.includes(name))).toEqual([])
  })

  it("runs as the unprivileged node user and bakes no secret into the image", () => {
    const runtime = dockerfile.slice(dockerfile.lastIndexOf("FROM "))
    expect(runtime).toMatch(/^USER node$/m)
    expect(dockerfile).not.toMatch(/^(ENV|ARG) .*(SECRET|KEY|PASSWORD|TOKEN)/im)
    expect(JSON.stringify(compose)).not.toMatch(/password=|:\/\/[^@/:"]+:[^@/"]+@/i)
  })
})
