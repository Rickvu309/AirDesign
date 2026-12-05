import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, symlinkSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { expect, it } from "vitest"

const skill = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

it("prints its commands when called by a path through a symlink", ({ onTestFinished }) => {
  const links = mkdtempSync(path.join(tmpdir(), "verify-link-"))
  onTestFinished(() => rmSync(links, { recursive: true, force: true }))
  symlinkSync(skill, path.join(links, "verify"))
  const ran = spawnSync(process.execPath, [path.join(links, "verify/bin/verify-airdesign.mjs")], { encoding: "utf8" })
  expect(ran.stdout).toContain("verify-airdesign launch")
})
