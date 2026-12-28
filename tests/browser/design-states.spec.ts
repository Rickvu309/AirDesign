import { execFileSync } from "node:child_process"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test"
import { test } from "./deck-test"
import { keptWait, keptWaitApproval } from "./kept-wait"
import { webDesignChecks } from "./web-design-checks"

type Kit = { page: Page; context: BrowserContext; out: string }
type State = { name: string; design: string | null }
type Unit = { states: State[] }
type Shard = { current: number; total: number }
type Look = {
  states: State[]
  shardStates: (selected: State[], shard: Shard) => State[]
  sweep: (
    selected: State[],
    open: (unit: Unit) => Promise<{ kit: Kit; close: () => Promise<void> }>,
    reached: (state: State, kit: Kit) => Promise<void>,
  ) => Promise<{ state: string; error: string }[]>
}
type Finding = { detector: string; selector: string; message: string }
type Scanner = { scan: (page: Page, options: object) => Promise<{ findings: Finding[]; used: number[] }> }
type Helper = {
  journeyKit: (given: { run: string; name: string; page: Page; context: BrowserContext; standIn: boolean }) => Promise<{
    kit: Omit<Kit, "out">
    out: string
  }>
}
type Reports = { writeReport: (root: string, name: string, shard: Shard, report: object) => void }
type Steps = { designShardOf: (env: NodeJS.ProcessEnv) => Shard }
type Pool = {
  contextPool: (
    browser: Browser,
    options: object,
  ) => {
    take: () => Promise<BrowserContext>
    give: (context: BrowserContext) => Promise<void>
    close: () => Promise<void>
  }
}

const root = process.cwd()
const skill = join(root, ".agents/skills/verify-airdesign")
const helper = join(skill, "bin/verify-airdesign.mjs")
const load = async <Module>(file: string) => (await import(pathToFileURL(file).href)) as Module
const swept = new Map<string, Finding[]>()
const ours = new Set<string>()

function seen(names: readonly string[], detector: string): string[] {
  return names
    .filter((name) => ours.has(name))
    .flatMap((name) => {
      const findings = swept.get(name)
      if (findings === undefined) throw new Error(`${name} was not reached, so nothing about it is known`)
      return findings
        .filter((finding) => finding.detector === detector)
        .map((finding) => `${name} ${finding.selector}: ${finding.message}`)
    })
}

const onlyThisMachine = ["--proxy-server=http://127.0.0.1:9", "--proxy-bypass-list=127.0.0.1;localhost"]

test.use({ launchOptions: { args: onlyThisMachine } })

test.describe.configure({ mode: "serial" })

test("loads product copy through workspace exports under Playwright", async () => {
  type PictureCopy = { replace: string }
  const { readReplaceImageCopy } = await load<{ readReplaceImageCopy: () => string }>(
    join(skill, "bin/product-copy.mjs"),
  )
  const { pictureCopy } = await load<{ pictureCopy: PictureCopy }>(join(root, "apps/web/src/copy/picture-copy.ts"))
  expect(readReplaceImageCopy()).toEqual(expect.any(String))
  expect(readReplaceImageCopy()).toBe(pictureCopy.replace)
})

test("every named state of this design shard is reached and scanned in one stack", async ({ browser }) => {
  test.setTimeout(
    keptWait(240_000, {
      why: "sweeps every named design state of its shard in one test, about 150 seconds on ci",
      until: "2027-02-18",
      approval: keptWaitApproval,
    }),
  )
  const started = performance.now()
  execFileSync("pnpm", ["--filter", "@airdesign/api", "build"], { cwd: root, stdio: "ignore" })
  const { run, origin } = JSON.parse(
    execFileSync(process.execPath, [helper, "launch", "--no-build"], { cwd: root, encoding: "utf8" }),
  ) as { run: string; origin: string }
  try {
    const { journeyKit } = await load<Helper>(helper)
    const { states, shardStates, sweep } = await load<Look>(join(skill, "look/states.mjs"))
    const { designShardOf } = await load<Steps>(join(root, "tooling/check/check-steps.mjs"))
    const shard = designShardOf(process.env)
    const selected = shardStates(states, shard)
    for (const state of selected) ours.add(state.name)
    const { scan } = await load<Scanner>(join(skill, "look/scan.mjs"))
    const { packageBuild } = await import("../../tooling/shared/package-build.mjs")
    const catalog = (await packageBuild(root, "@airdesign/catalog")) as {
      catalog: unknown
      projectTools: (all: unknown) => { name: string }[]
    }
    const identifiers = catalog.projectTools(catalog.catalog).map((tool) => tool.name)
    const rows: { page: string; findings: Finding[] }[] = []
    const used = new Set<number>()
    const designFailures: string[] = []
    const { contextPool } = await load<Pool>(join(skill, "look/context-pool.mjs"))
    const contexts = contextPool(browser, {
      baseURL: origin,
      storageState: { cookies: [], origins: [] },
      viewport: { width: 1470, height: 923 },
      deviceScaleFactor: 2,
      reducedMotion: "reduce",
    })
    const failed = await sweep(
      selected,
      async (unit) => {
        const context = await contexts.take()
        const page = await context.newPage()
        page.setDefaultTimeout(20_000)
        const name = `scan-${unit.states.map((state) => state.name).join("+")}`
        const { kit, out } = await journeyKit({ run, name, page, context, standIn: false })
        return { kit: { ...kit, out }, close: () => contexts.give(context) }
      },
      async (state, kit) => {
        await kit.page.evaluate(() => document.fonts.ready.then(() => undefined))
        const scanned = await scan(kit.page, { scope: state.name, identifiers })
        rows.push({ page: state.name, findings: scanned.findings })
        swept.set(state.name, scanned.findings)
        for (const index of scanned.used) used.add(index)
        for (const [id, name, verify] of webDesignChecks) {
          if (name !== state.name) continue
          try {
            await verify(kit.page)
          } catch (error) {
            designFailures.push(`${id}: ${String(error)}`)
          }
        }
      },
    )
    await contexts.close()
    const failures = failed.map((failure) => ({ page: failure.state, error: failure.error }))
    rows.sort((a, b) => a.page.localeCompare(b.page))
    const { writeReport } = await load<Reports>(join(root, "tooling/source-checks/design-findings.mjs"))
    writeReport(root, "states", shard, {
      rows,
      used: [...used],
      failures,
      seconds: (performance.now() - started) / 1000,
    })
    expect(failures, "every named state is reached").toEqual([])
    expect(rows.length).toBe(selected.length)
    expect(designFailures).toEqual([])
  } finally {
    execFileSync(process.execPath, [helper, "stop", run], { cwd: root, stdio: "ignore" })
  }
})

const editing = ["blank-deck", "slides-several", "editor-text-focused", "editor-selected", "doom-agent-empty"]

test("the Agent panel names a tool's work in plain words, never its internal name", () => {
  expect(
    seen(["doom-agent-working", "doom-agent-done"], "internal-identifier"),
    "a step shows an internal tool name",
  ).toEqual([])
})

test("the Agent panel shows an empty state before the first ask", () => {
  expect(seen(editing, "empty-region"), "the Agent panel is an empty column").toEqual([])
})

test("a selected text box draws one frame, not two", () => {
  expect(seen(["editor-text-focused"], "stacked-frames"), "a selected text box draws two frames").toEqual([])
})

test("an empty placeholder on a blank slide shows that it is there", () => {
  expect(seen(["blank-deck"], "invisible-control"), "an empty placeholder paints nothing").toEqual([])
})

test("text in the real app meets WCAG AA contrast", () => {
  expect(seen([...swept.keys()], "text-contrast"), "text is below WCAG AA contrast").toEqual([])
})

test("the landing header keeps its name clear over the headline show", () => {
  const landing = ["landing-show-playing", "landing-show-paused", "landing-show-reduced"]
  expect(
    seen(landing, "overflowing-text"),
    "the fixed header name is flagged as clipped over the headline show",
  ).toEqual([])
})

test("the Doom slide canvas paints no ring the theme does not draw while it holds focus", () => {
  const canvasKeys = ["group-deleted", "two-selected", "three-moved", "tone-many", "zoom-selection"]
  expect(seen(canvasKeys, "focus-visible"), "the slide canvas holds focus with no ring").toEqual([])
})
