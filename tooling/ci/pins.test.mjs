import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { pinFaults, postgresFaults, repoFloatingPins } from "./pins.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const sha = "55cc8345863c7cc4c66a329aec7e433d2d1c52a9"
const digest = `sha256:${"a".repeat(64)}`

const repo = (files) => {
  const all = {
    "package.json": JSON.stringify({ packageManager: "pnpm@12.10.1" }),
    "self-host.Dockerfile": `FROM node:24.22.3-bookworm-slim@${digest} AS build\nRUN npm i -g pnpm@12.10.1\nFROM build\n`,
    ...files,
  }
  return pinFaults(Object.keys(all), (file) => all[file])
}

const workflow = (step) => `jobs:\n  run:\n    steps:\n${step}`

test("this repository pins every version", () => {
  assert.deepEqual(repoFloatingPins(root), [])
})

test("pinned actions, digests and machine-named cache keys pass", () => {
  assert.deepEqual(
    repo({
      ".github/workflows/ci.yml": workflow(
        `      - uses: actions/checkout@${sha}\n      - uses: ./.github/actions/postgres\n      - if: always()\n        uses: actions/cache@${sha}\n        id: c\n        with:\n          key: x-\${{ runner.os }}-\${{ runner.arch }}-\${{ hashFiles('pnpm-lock.yaml') }}\n`,
      ),
      "compose.yaml": `services:\n  app:\n    build:\n      context: .\n    image: airdesign:local\n  db:\n    image: postgres:18.6-bookworm@${digest}\n`,
    }),
    [],
  )
})

test("an action on a tag is refused with the commit form named", () => {
  const faults = repo({ ".github/workflows/ci.yml": workflow("      - uses: actions/checkout@v4\n") })
  assert.equal(faults.length, 1)
  assert.match(faults[0], /uses actions\/checkout@v4.*uses: actions\/checkout@<the 40-character commit>.*commits\/v4/)
})

test("an image on a tag is refused with the digest form named, in a Dockerfile, compose and a workflow", () => {
  const faults = repo({
    "self-host.Dockerfile": "FROM node:24.22.3-bookworm-slim\nRUN npm i -g pnpm@12.10.1\n",
    "compose.yaml": "services:\n  db:\n    image: postgres:18.6-bookworm\n",
    ".github/workflows/ci.yml": workflow("    container: ubuntu:24.04\n"),
  })
  assert.equal(faults.length, 3)
  for (const fault of faults) assert.match(fault, /is a tag.*@sha256:<index digest>/)
})

test("a cache key without the runner's system and architecture is refused, after an if line too", () => {
  const faults = repo({
    ".github/actions/p/action.yml": `runs:\n  steps:\n    - if: always()\n      uses: actions/cache/restore@${sha}\n      id: c\n      with:\n        key: chromium-\${{ runner.os }}-1\n        restore-keys: chromium-\n`,
  })
  assert.equal(faults.length, 2)
  for (const fault of faults) assert.match(fault, /does not name the machine.*runner\.os \}\}-\$\{\{ runner\.arch/)
})

test("every line of a restore-keys list names the machine, however the list is written", () => {
  const good = "fonts-${{ runner.os }}-${{ runner.arch }}-"
  const restoring = (keys) =>
    repo({
      ".github/actions/p/action.yml": `runs:\n  steps:\n    - uses: actions/cache@${sha}\n      with:\n        key: ${good}1\n        restore-keys:${keys}\n        path: x\n`,
    })
  const line = "\n          "
  assert.deepEqual(restoring(` |${line}${good}1${line}${good}`), [])
  for (const keys of [` |${line}${good}${line}fonts-`, ` |${line}${good}\n${line}fonts-`, `${line}fonts-`]) {
    const faults = restoring(keys)
    assert.equal(faults.length, 1, keys)
    assert.match(faults[0], /cache restore-keys fonts- does not name the machine/)
  }
})

test("a literal Node, a floating pnpm or a Dockerfile pnpm apart from the pin is refused", () => {
  assert.match(
    repo({ ".github/workflows/ci.yml": workflow("      - with:\n          node-version: 24\n") })[0],
    /node-version-file: \.node-version/,
  )
  assert.match(repo({ "package.json": JSON.stringify({ packageManager: "pnpm@12" }) })[0], /exact release/)
  assert.match(
    repo({ "self-host.Dockerfile": `FROM node:24@${digest}\nRUN npm i -g pnpm@12.11.0\n` })[0],
    /installs pnpm@12\.11\.0.*Write pnpm@12\.10\.1/,
  )
})

test("the hosting-files step runs the pin check", () => {
  assert.match(fs.readFileSync(path.join(root, "tooling/source-checks/hosting-files.mjs"), "utf8"), /repoFloatingPins/)
})

const postgres = ({ image = "18.7", server = "18.7", from = "18.6" } = {}) =>
  postgresFaults({
    compose: `services:\n  postgres:\n    image: postgres:${image}-bookworm@${digest}\n`,
    script: `set -e\n\nserver="postgresql-18_${server}-1.pgdg24.04+5_amd64.deb ${"b".repeat(64)}"\n`,
    walk: `upgrade_from=postgres:${from}-bookworm@${digest}\n`,
  })

test("CI's PostgreSQL, the self-host image and the walk's upgrade agree", () => {
  assert.deepEqual(postgres(), [])
})

test("CI on another PostgreSQL than the self-host image is refused with the lines to write", () => {
  const faults = postgres({ server: "18.6" })
  assert.equal(faults.length, 1)
  assert.match(
    faults[0],
    /installs PostgreSQL 18\.6, but compose\.yaml pins 18\.7.*libpq5 18\.7 in https:\/\/apt\.postgresql\.org/,
  )
})

test("an install that names no release, as main had before this rule, is refused", () => {
  const faults = postgresFaults({
    compose: `services:\n  postgres:\n    image: postgres:18.7-bookworm@${digest}\n`,
    script: "awk '$1 == \"Package:\"' | sort -V | tail -1\n",
    walk: `upgrade_from=postgres:18.6-bookworm@${digest}\n`,
  })
  assert.equal(faults.length, 1)
  assert.match(faults[0], /of no named release/)
})

test("an upgrade from the same, a newer or another major PostgreSQL, or none, is refused", () => {
  for (const from of ["18.7", "18.8", "17.9"]) {
    const faults = postgres({ from })
    assert.equal(faults.length, 1, from)
    assert.match(faults[0], /upgrade_from must be the PostgreSQL 18 image compose\.yaml pinned before 18\.7/)
  }
  assert.equal(
    postgresFaults({ compose: `  postgres:\n    image: postgres:18.7-bookworm@${digest}\n`, script: "", walk: "" })
      .length,
    2,
  )
})
