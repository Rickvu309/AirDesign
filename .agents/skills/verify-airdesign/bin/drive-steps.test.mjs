import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { ariaNames, fullNames, grammar, nearest, parseStep, parseSteps } from "./drive-steps.mjs"

const cli = fileURLToPath(new URL("./verify-airdesign.mjs", import.meta.url))
const step = (text) => {
  const read = parseStep(text)
  if (!read.ok) throw new Error(read.message)
  return Object.fromEntries(Object.entries(read.step).filter(([key]) => key !== "said"))
}

describe("drive steps", () => {
  it("reads a person's steps as a few words each", () => {
    expect(step("new deck")).toEqual({ verb: "new-deck" })
    expect(step("new deck style consulting format standard")).toEqual({
      verb: "new-deck",
      style: "consulting",
      format: "standard",
    })
    expect(step("new deck format wide")).toEqual({ verb: "new-deck", format: "wide" })
    expect(parseStep("new deck format square").ok).toBe(false)
    expect(step("new page portrait")).toEqual({ verb: "new-page", format: "portrait" })
    expect(parseStep("new page wide").ok).toBe(false)
    expect(parseStep("new page").ok).toBe(false)
    expect(step("sign in as ada@example.com")).toEqual({ verb: "sign-in", email: "ada@example.com" })
    expect(step("click Add slide")).toMatchObject({ target: { kind: "control", name: "Add slide" }, count: 1 })
    expect(step("click tab Export")).toMatchObject({ target: { kind: "control", role: "tab", name: "Export" } })
    expect(step("right-click slide 2")).toMatchObject({ target: { kind: "slide", n: 2 }, button: "right" })
    expect(step("double-click layer Deliver")).toMatchObject({ target: { kind: "layer", name: "Deliver" }, count: 2 })
    expect(step("select Order lookup")).toMatchObject({
      verb: "click",
      target: { kind: "layer", name: "Order lookup" },
    })
    expect(step("fill Ask Aira with Make the title bolder")).toEqual({
      verb: "fill",
      control: { name: "Ask Aira" },
      text: "Make the title bolder",
    })
    expect(step("drag Logo by -40 12")).toEqual({ verb: "drag", layer: "Logo", dx: -40, dy: 12 })
    expect(step("size 393x852")).toEqual({ verb: "size", width: 393, height: 852 })
  })

  it("names keys the way Playwright presses them", () => {
    expect(step("press mod+z esc enter")).toEqual({ verb: "press", keys: ["ControlOrMeta+z", "Escape", "Enter"] })
  })

  it("waits only on things a person can see", () => {
    expect(step("see no Marker 12")).toEqual({ verb: "see", absent: true, name: "Marker 12" })
    expect(step('see button "Stop"')).toEqual({ verb: "see", absent: false, role: "button", name: "Stop" })
    expect(step("wait saved")).toEqual({ verb: "wait-saved" })
    expect(parseStep("wait 2 seconds").ok).toBe(false)
  })

  it("takes a picture of the page, a region, one layer or one control", () => {
    expect(step("shot")).toEqual({ verb: "shot", region: "page" })
    expect(step("shot canvas as placed")).toEqual({ verb: "shot", region: "canvas", label: "placed" })
    expect(step("shot layer Deliver")).toEqual({ verb: "shot", layer: "Deliver" })
    expect(step("shot dialog Share")).toEqual({ verb: "shot", control: { role: "dialog", name: "Share" } })
    expect(step("shot region 0 0 600 400")).toEqual({ verb: "shot", clip: { x: 0, y: 0, width: 600, height: 400 } })
    expect(parseStep("shot Share").ok).toBe(false)
  })

  it("reads back saved layers and field values", () => {
    expect(step("read layers")).toEqual({ verb: "read", layers: true })
    expect(step("read layer Headline")).toEqual({ verb: "read", layer: "Headline" })
    expect(step("read textbox Zoom")).toEqual({ verb: "read", control: { role: "textbox", name: "Zoom" } })
  })

  it("keeps an agent's execute script whole", () => {
    expect(step('agent update({ target: "{result}", labelAt: 0.25 })')).toEqual({
      verb: "agent",
      script: 'update({ target: "{result}", labelAt: 0.25 })',
    })
  })

  it("refuses an unknown step with every step it knows", () => {
    const read = parseSteps(["new deck", "jump to slide 3"])
    expect(read.ok).toBe(false)
    expect(read.message).toContain('cannot read step "jump to slide 3"')
    expect(read.message).toContain("press <chord>")
    const none = parseSteps(["", " "])
    expect(none.ok).toBe(false)
    expect(none.message).toMatch(/^name at least one step\./)
    expect(none.message).toContain("press <chord>")
  })
})

describe("what a failed step shows instead", () => {
  it("lists the closest controls on the page first", () => {
    const snapshot = [
      "- banner:",
      '  - button "Present"',
      '  - button "Share"',
      '  - button "Add slide"',
      '  - tab "Export"',
      '  - button "Say \\"hi\\""',
    ].join("\n")
    const names = ariaNames(snapshot)
    expect(names).toContainEqual({ role: "button", name: 'Say "hi"' })
    const shown = names.map((each) => `${each.role} "${each.name}"`)
    expect(nearest("Add slides", shown, 2)).toEqual(['button "Add slide"', 'button "Present"'])
  })
})

describe("a name that holds the words but is not them", () => {
  it("is offered as what the step may have meant, never matched", () => {
    const shown = [
      { role: "button", name: "Slide 2 of 2" },
      { role: "button", name: "Slide 1 of 2" },
      { role: "button", name: "Slide 2" },
    ]
    expect(fullNames("Slide 2", shown)).toEqual([{ role: "button", name: "Slide 2 of 2" }])
    expect(fullNames("slide", shown)).toHaveLength(3)
  })
})

describe("verify-airdesign drive", () => {
  const run = (args) => {
    const home = mkdtempSync(path.join(os.tmpdir(), "drive-cli-"))
    try {
      return spawnSync(process.execPath, [cli, "drive", ...args], {
        encoding: "utf8",
        env: { ...process.env, HOME: home },
      })
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  }

  it("exits 2 with the step list for a step it cannot read, before it looks for the app", () => {
    const answer = run(["any-run", "jump"])
    expect(answer.status).toBe(2)
    expect(answer.stdout).toBe("")
    expect(answer.stderr).toContain('cannot read step "jump"')
  })

  it("exits 2 and names launch when the run is not running", () => {
    const answer = run(["gone-run", "new deck"])
    expect(answer.status).toBe(2)
    expect(answer.stderr).toContain("no running instance for run gone-run; start one with verify-airdesign launch")
  })

  const everyStep = (text) => {
    for (const line of grammar.filter((each) => !each.startsWith(" "))) expect(text).toContain(line.split(/\s{2,}/)[0])
    expect(text).toContain("verify-airdesign drive <run> 'new deck'")
  }

  it("prints every step and an example for --help, and exits 0", () => {
    const answer = run(["--help"])
    expect(answer.status).toBe(0)
    everyStep(answer.stdout)
    expect(answer.stdout).toContain("Names match in full")
  })

  it("prints every step and an example when no step is named, and exits 2", () => {
    const answer = run(["some-run"])
    expect(answer.status).toBe(2)
    expect(answer.stderr).toContain("name at least one step")
    everyStep(answer.stderr)
  })

  it("exits 2 for a flag it does not know", () => {
    expect(run(["gone-run", "new deck", "--fast"]).stderr).toContain("unknown flag --fast")
  })
})
