import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { gzipSync } from "node:zlib"
import { changelogFaults, readChangelog, renderChangelog } from "./changelog.mjs"
import { cut, ReleaseRefusal } from "./release.mjs"
import { nodeIndex, postgresSecurity, postgresVersions, readPins } from "./runtime-pins.mjs"

const digest = (letter) => `sha256:${letter.repeat(64)}`

const recorded = {
  node: [
    { version: "v25.3.0", date: "2026-12-08", security: true },
    { version: "v24.24.0", date: "2026-12-07", security: true },
    { version: "v24.23.0", date: "2026-11-30", security: false },
    { version: "v24.22.3", date: "2026-11-10", security: true },
    { version: "v22.30.1", date: "2026-12-07", security: true },
  ],
  postgres: [
    { major: "19", latestMinor: "0", current: true },
    { major: "18", latestMinor: "7", current: false },
    { major: "17", latestMinor: "12", current: false },
  ],
  security:
    "<tr><td>CVE-2026-120151</td><td>18, 17, 16, 15</td><td>18.7, 17.12, 16.16, 15.20</td><td>core server</td><td>8.8</td></tr><tr><td>CVE-2026-1</td><td>18</td><td>18.2</td></tr>",
  packages: [
    "Package: libpq5\nVersion: 18.7-1.pgdg24.04+2\nFilename: pool/main/p/postgresql-18/libpq5_18.7-1.pgdg24.04+2_amd64.deb\nSHA256: " +
      "c".repeat(64),
    "Package: postgresql-18\nVersion: 18.7-1.pgdg24.04+5\nFilename: pool/main/p/postgresql-18/postgresql-18_18.7-1.pgdg24.04+5_amd64.deb\nSHA256: " +
      "d".repeat(64),
    "Package: postgresql-18\nVersion: 18.6-1.pgdg24.04+2\nFilename: pool/main/p/postgresql-18/postgresql-18_18.6-1.pgdg24.04+2_amd64.deb\nSHA256: " +
      "e".repeat(64),
  ].join("\n\n"),
}

const upstream = (answers = recorded) => {
  const asked = []
  const fetch = async (url, init = {}) => {
    asked.push(url)
    const reply = (body, headers = {}) => ({
      ok: true,
      status: 200,
      text: async () => body,
      arrayBuffer: async () => body,
      headers: new Headers(headers),
    })
    if (url === nodeIndex) return reply(JSON.stringify(answers.node))
    if (url === postgresVersions) return reply(JSON.stringify(answers.postgres))
    if (url === postgresSecurity) return reply(answers.security)
    if (url.startsWith("https://auth.docker.io/token")) return reply(JSON.stringify({ token: "recorded" }))
    if (url.includes("/library/node/manifests/24.24.0-bookworm-slim") && init.method === "HEAD")
      return reply("", { "docker-content-digest": digest("1") })
    if (url.includes("/library/postgres/manifests/18.7-bookworm") && init.method === "HEAD")
      return reply("", { "docker-content-digest": digest("2") })
    if (url.endsWith("binary-amd64/Packages.gz")) return reply(gzipSync(answers.packages))
    return { ok: false, status: 404, text: async () => "", headers: new Headers() }
  }
  return { fetch, asked }
}

const offline = async () => {
  throw new TypeError("fetch failed")
}

const repo = ({ node = "24.24.0", postgres = "18.7" } = {}) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "runtime-pins-"))
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), text)
  }
  write("package.json", `{\n  "name": "airdesign",\n  "version": "0.0.1",\n  "private": true\n}\n`)
  write("packages/catalog/src/product-version.ts", `export const productVersion = "0.0.1"\n`)
  write(
    "CHANGELOG.md",
    renderChangelog([{ version: "0.0.1", date: "2026-12-10", through: "aaaaaaaaaa", groups: {}, internal: 1 }]),
  )
  write(".node-version", `${node}\n`)
  write(
    "self-host.Dockerfile",
    `FROM node:${node}-bookworm-slim@${digest("a")} AS build\nFROM node:${node}-bookworm-slim@${digest("a")}\n`,
  )
  write("compose.yaml", `services:\n  postgres:\n    image: postgres:${postgres}-bookworm@${digest("b")}\n`)
  write(
    "tooling/ci/postgres.sh",
    `set -e\n\nserver="postgresql-18_${postgres}-1.pgdg24.04+5_amd64.deb ${"f".repeat(64)}"\n`,
  )
  return root
}

const git = (command, args) => {
  const line = args.join(" ")
  if (command !== "git") throw new Error(`no ${command} in this test`)
  if (line === "status --porcelain" || line.startsWith("ls-remote") || line.startsWith("merge-base")) return ""
  if (line === "rev-parse HEAD") return "b".repeat(40)
  if (line.startsWith("rev-parse -q --verify")) throw new Error("no tag")
  throw new Error(`unexpected git ${line}`)
}

const releaseIn = async (root, { args = ["patch"], fetch }) => {
  const printed = []
  const done = await cut({
    root,
    args,
    now: new Date("2026-12-11T01:00:00Z"),
    fetch,
    namesFirm: () => false,
    run: git,
    fetchPulls: () => [{ number: 7, title: "Show the version", files: ["apps/web/src/a.tsx"], body: "" }],
    print: (line) => printed.push(line),
  })
  return { done, printed }
}

const refusal = async (action) => {
  try {
    await action()
  } catch (error) {
    assert.ok(error instanceof ReleaseRefusal, String(error))
    return error.message
  }
  assert.fail("the release was cut")
}

test("the pins are read from the files that hold them", () => {
  assert.deepEqual(
    readPins(repo()).map(({ file, current }) => `${file} ${current}`),
    [".node-version 24.24.0", "self-host.Dockerfile 24.24.0", "compose.yaml 18.7", "tooling/ci/postgres.sh 18.7"],
  )
})

test("pins at the newest release of their line cut the release with one line each", async () => {
  const root = repo()
  const { done, printed } = await releaseIn(root, upstream())
  assert.equal(done.next, "0.0.2")
  assert.deepEqual(printed, [
    "Node (.node-version): 24.24.0, newest 24.24.0, up to date",
    "Node image (self-host.Dockerfile): 24.24.0, newest 24.24.0, up to date",
    "PostgreSQL image (compose.yaml): 18.7, newest 18.7, up to date",
    "CI's PostgreSQL (tooling/ci/postgres.sh): 18.7, newest 18.7, up to date",
  ])
  assert.equal(readChangelog(root)[0].note, undefined)
})

test("a security release since a pin refuses the release and names every edit", async () => {
  const root = repo({ node: "24.22.3", postgres: "18.6" })
  const before = fs.readFileSync(path.join(root, "package.json"), "utf8")
  const message = await refusal(() => releaseIn(root, upstream()))
  assert.match(message, /Node \(\.node-version\): 24\.22\.3, newest 24\.24\.0, 24\.24\.0 is a security release/)
  assert.match(message, /PostgreSQL image \(compose\.yaml\): 18\.6, newest 18\.7, 18\.7 is a security release/)
  assert.match(message, /\.node-version: write 24\.24\.0/)
  assert.match(
    message,
    new RegExp(`self-host\\.Dockerfile: write node:24\\.24\\.0-bookworm-slim@${digest("1")} in both FROM lines`),
  )
  assert.match(message, new RegExp(`compose\\.yaml: write image: postgres:18\\.7-bookworm@${digest("2")}`))
  assert.match(message, /tests\/self-host\/walk\.sh: write upgrade_from=/)
  assert.match(message, new RegExp(`server="postgresql-18_18\\.7-1\\.pgdg24\\.04\\+5_amd64\\.deb ${"d".repeat(64)}"`))
  assert.match(message, new RegExp(`client="libpq5_18\\.7-1\\.pgdg24\\.04\\+2_amd64\\.deb ${"c".repeat(64)}"`))
  assert.match(message, /--stale-runtime "<why>"/)
  assert.equal(fs.readFileSync(path.join(root, "package.json"), "utf8"), before)
})

test("a release that is not a security release is printed and the release is cut", async () => {
  const answers = {
    ...recorded,
    node: [{ version: "v24.25.0", security: false }, ...recorded.node],
  }
  const { done, printed } = await releaseIn(repo(), upstream(answers))
  assert.equal(done.next, "0.0.2")
  assert.equal(printed[0], "Node (.node-version): 24.24.0, newest 24.25.0, no security release in between")
})

test("a PostgreSQL minor counts as a security release only when the security page names it", async () => {
  const { printed } = await releaseIn(repo(), upstream({ ...recorded, postgres: [{ major: "18", latestMinor: "8" }] }))
  assert.equal(printed[2], "PostgreSQL image (compose.yaml): 18.7, newest 18.8, no security release in between")
})

test("with no network the release says it could not check and stops", async () => {
  const message = await refusal(() => releaseIn(repo(), { fetch: offline }))
  assert.match(message, /could not compare the pinned runtimes with upstream: fetch failed/)
  assert.match(message, /--stale-runtime "<why>"/)
})

test("--stale-runtime cuts it anyway and writes the reason into the changelog, which reads back unchanged", async () => {
  const pending = repo({ node: "24.22.3", postgres: "18.6" })
  await releaseIn(pending, {
    ...upstream(),
    args: ["patch", "--stale-runtime", "the fix release cannot wait for the image"],
  })
  assert.match(
    readChangelog(pending)[0].note,
    /^Released with a security release pending for Node 24\.22\.3 \(24\.24\.0\), Node image 24\.22\.3 \(24\.24\.0\), PostgreSQL image 18\.6 \(18\.7\), CI's PostgreSQL 18\.6 \(18\.7\): the fix release cannot wait for the image$/,
  )
  assert.deepEqual(changelogFaults(pending), [])

  const away = repo()
  await releaseIn(away, { fetch: offline, args: ["patch", "--stale-runtime", "on a train"] })
  assert.equal(readChangelog(away)[0].note, "Released without comparing the pinned runtimes with upstream: on a train")
  assert.deepEqual(changelogFaults(away), [])
})

test("a reason shaped like a secret is refused before anything is asked", async () => {
  const { fetch, asked } = upstream()
  const message = await refusal(() =>
    releaseIn(repo(), { fetch, args: ["patch", "--stale-runtime", `key sk-ant-${"x".repeat(24)}`] }),
  )
  assert.match(message, /shaped like a secret/)
  assert.deepEqual(asked, [])
})
