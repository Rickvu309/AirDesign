import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { interCss, repoOf, resolverFor } from "./logic.mjs"

it("opens a file, a file at a line it has, and an https link, and nothing else", () => {
  const repo = mkdtempSync(path.join(tmpdir(), "logic-refs-"))
  writeFileSync(path.join(repo, "proof.md"), "one\ntwo\nthree\n")
  const resolves = resolverFor(repo)
  expect(resolves("proof.md")).toBe(true)
  expect(resolves("proof.md:3")).toBe(true)
  expect(resolves("proof.md#outcomes")).toBe(true)
  expect(resolves("proof.md:9")).toBe(false)
  expect(resolves("absent.md")).toBe(false)
  expect(resolves(".")).toBe(false)
  expect(resolves("https://github.com/o/r/releases/download/proof-4/run.png")).toBe(true)
  expect(resolves("http://example.test/run.png")).toBe(false)
})

it("embeds Inter from the repo, and nothing when it is not installed", () => {
  const bare = mkdtempSync(path.join(tmpdir(), "logic-font-"))
  expect(interCss(bare)).toBe("")
  const repo = mkdtempSync(path.join(tmpdir(), "logic-font-"))
  const folder = path.join(repo, "apps/web/node_modules/@fontsource-variable/inter/files")
  mkdirSync(folder, { recursive: true })
  writeFileSync(path.join(folder, "inter-latin-wght-normal.woff2"), "font")
  expect(interCss(repo)).toContain(
    'font-family:"Inter Variable";font-weight:100 900;src:url(data:font/woff2;base64,Zm9udA==)',
  )
})

const checkout = realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../.."))

describe("repoOf", () => {
  it("reads evidence against the checkout the agent works in", () => {
    expect(realpathSync(repoOf(path.join(checkout, "apps")))).toBe(checkout)
  })

  it("falls back to the tool's own checkout when run outside any repository", ({ onTestFinished }) => {
    const outside = mkdtempSync(path.join(tmpdir(), "show-outside-"))
    onTestFinished(() => rmSync(outside, { recursive: true, force: true }))
    expect(realpathSync(repoOf(outside))).toBe(checkout)
  })
})

describe("logic command", () => {
  it("runs when called by a path through a symlink", ({ onTestFinished }) => {
    const links = mkdtempSync(path.join(tmpdir(), "show-link-"))
    onTestFinished(() => rmSync(links, { recursive: true, force: true }))
    symlinkSync(path.join(checkout, ".agents/skills/show-airdesign"), path.join(links, "show"))
    const ran = spawnSync(process.execPath, [path.join(links, "show/bin/logic.mjs")], { encoding: "utf8" })
    expect(ran.status).toBe(1)
    expect(ran.stderr).toContain("name a tree file")
  })
})
