import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { connectTarget, loopback, outsideMessage } from "./no-network.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")

test("loopback names and addresses stay allowed", () => {
  for (const host of ["localhost", "127.0.0.1", "127.8.0.1", "::1", "[::1]", "::ffff:127.0.0.1", "app.localhost", ""])
    assert.equal(loopback(host), true, host)
})

test("any other host is outside", () => {
  for (const host of ["raw.githubusercontent.com", "example.com", "10.0.0.1", "8.8.8.8", "localhost.example.com"])
    assert.equal(loopback(host), false, host)
})

test("each form of connect names its host, and a socket path is local", () => {
  assert.deepEqual(connectTarget([443, "example.com"]), { host: "example.com", port: 443 })
  assert.deepEqual(connectTarget([{ host: "example.com", port: 443 }]), { host: "example.com", port: 443 })
  assert.deepEqual(connectTarget([[{ host: "example.com", port: 443 }, null]]), { host: "example.com", port: 443 })
  assert.deepEqual(connectTarget([5432]), { host: "localhost", port: 5432 })
  assert.equal(connectTarget([{ path: "/run/postgresql/.s.PGSQL.5432" }]), undefined)
  assert.equal(connectTarget(["/run/postgresql/.s.PGSQL.5432"]), undefined)
})

test("the message names the host and the fix", () => {
  const message = outsideMessage("raw.githubusercontent.com", 443)
  assert.match(message, /reached raw\.githubusercontent\.com:443/)
  assert.match(message, /doom-screenshots\.test\.ts/)
  assert.match(message, /127\.0\.0\.1/)
})

test("every vitest project runs the guard", () => {
  const config = fs.readFileSync(path.join(root, "vitest.config.mts"), "utf8")
  assert.match(config, /setupFiles: \[[^\]]*"tooling\/vitest\/vitest-no-network\.mjs"/)
  assert.equal([...config.matchAll(/extends: true/g)].length, [...config.matchAll(/name: "/g)].length)
})
