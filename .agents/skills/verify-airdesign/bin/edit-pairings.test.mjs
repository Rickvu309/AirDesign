import { execFileSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { opNames, reloads } from "./edit-ops.mjs"
import { faultsOf, judge, labelOf, pairingsFor } from "./edit-pairings.mjs"
import { scenarios } from "./edit-scenarios.mjs"
import { differences, visible } from "./edit-world.mjs"
import { readPairings } from "./prove-edits.mjs"

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..")

const tab = (more = {}) => ({
  equal: true,
  readable: true,
  differ: [],
  pending: 0,
  status: "saved",
  lost: 0,
  notices: [],
  ...more,
})
const ended = (tabs = {}, more = {}) => ({
  end: { fold: { nodes: new Map() }, twice: [], tabs: { a: tab(), b: tab(), ...tabs }, ...more },
})
const S = { deck: { frame: "w:6" }, doom: { propOf: (node, prop) => node?.[prop] } }
const pure = (code, control) => ({ kind: "pair", a: code, after: code, b: code, s: code, control })
const row = (scenario, pairing, nodes) => ({
  scenario,
  pairing: labelOf(pairing),
  code: pairing,
  faults: [],
  nodes,
  log: ["a move"],
})

describe("the pairings box", () => {
  it("names only ops it can run in every scenario, so a new scenario is one entry", () => {
    for (const scenario of scenarios)
      for (const [who, op] of scenario.steps)
        expect(who === "agent" ? opNames.agent : opNames.person, `${scenario.name}: ${who} ${op}`).toContain(op)
    expect(new Set(scenarios.map((each) => each.name)).size).toBe(scenarios.length)
  })

  it("runs every pairing of main and head, crosses a reload both ways, and rolls back and forward", () => {
    const plain = pairingsFor({ steps: [["a", "move"]] })
    expect(plain.filter((each) => each.kind === "pair")).toHaveLength(8)
    expect(plain.filter((each) => each.kind === "roll").map(labelOf)).toEqual([
      "head everywhere, then main everywhere with an edit waiting",
      "main everywhere, then head everywhere with an edit waiting",
    ])
    const reloading = pairingsFor({ steps: [["a", "reload"]] })
    expect(reloading.filter((each) => each.kind === "pair" && each.after !== each.a)).toHaveLength(8)
    expect(reloading.filter((each) => each.control).map(labelOf)).toEqual([
      "a m, b m, server m, no reload",
      "a h, b h, server h, no reload",
    ])
    expect([...reloads].every((op) => opNames.person.includes(op))).toBe(true)
  })

  it("fails a run whose tab differs, waits, loses an edit untold, stores one twice, or misses an expected link", () => {
    expect(faultsOf({}, ended(), S)).toEqual([])
    expect(faultsOf({}, { threw: "boom" }, S)).toEqual(["threw: boom"])
    const faults = faultsOf(
      { expect: [{ node: "frame", bound: "radius" }] },
      ended(
        {
          a: tab({ equal: false, differ: ["nodes.w:5.box: tab 1, server 2"], pending: 2, status: "offline" }),
          b: tab({ lost: 1 }),
        },
        { twice: ["a1-0001"], fold: { nodes: new Map([["w:6", { bound: {} }]]) } },
      ),
      S,
    )
    expect(faults).toEqual([
      "tab a differs from the server: nodes.w:5.box: tab 1, server 2",
      "tab a has 2 edits left waiting (offline)",
      "tab b lost 1 edits and told no one",
      "stored twice: a1-0001",
      "frame lost its radius style link (bound {})",
    ])
    expect(faultsOf({}, ended({ b: tab({ lost: 1, notices: ["stale"] }) }), S)).toEqual([])
  })

  it("fails a scenario whose reload changes the deck on head only, and names the reload main had as fixed", () => {
    const same = JSON.stringify({ nodes: { x: { origin: 1 } } })
    const lost = JSON.stringify({ nodes: { x: {} } })
    const rows = (headReload, mainReload) => [
      row("s", pure("head", false), headReload),
      row("s", pure("head", true), same),
      row("s", pure("main", false), mainReload),
      row("s", pure("main", true), same),
    ]
    const head = judge(rows(lost, same))
    expect(head.failed).toHaveLength(1)
    expect(head.failed[0].fault).toBe(
      "the reload changes the deck on head, and on main it does not: nodes.x.origin: with the reload undefined, without 1",
    )
    expect(judge(rows(same, lost)).notes).toContain("fixed: s: the reload changes the deck on main, not on head")
    expect(judge(rows(lost, lost)).notes).toContain("also on main: s: the reload changes the deck on main and on head")
    expect(judge(rows(same, same))).toEqual({ failed: [], notes: [], runs: 4 })
  })

  it("judges a fix the server holds only where the server runs head's code", () => {
    const lost = { ...ended(), reshaped: { node: "w:6", box: { w: 9 } } }
    const kept = [{ kept: "box", onHeadServer: true }]
    const S = { deck: {}, doom: { propOf: (node, prop) => node?.[prop], sameValue: (one, two) => one === two } }
    const wanted = ["the other tab's resize inside the block was lost (box undefined)"]
    const mixed = (s) => ({ kind: "pair", a: "main", after: "main", b: "main", s, control: false })
    expect(faultsOf({ expect: kept }, lost, S, mixed("head"))).toEqual(wanted)
    expect(faultsOf({ expect: kept }, lost, S)).toEqual(wanted)
    expect(faultsOf({ expect: kept }, lost, S, mixed("main"))).toEqual([])
    expect(faultsOf({ expect: kept }, lost, S, { kind: "roll", from: "main", to: "head" })).toEqual([])
  })

  it("judges a fix the undoing tab holds only where that tab runs head's code from start to end", () => {
    const unlinked = { ...ended(), end: { ...ended().end, fold: { nodes: new Map() } } }
    const linked = [{ linked: true, onHeadTab: true }]
    const blocks = { blockRoots: () => [] }
    const S = { deck: {}, blocks, doom: { propOf: () => undefined, sameValue: (one, two) => one === two } }
    const pair = (a, after) => ({ kind: "pair", a, after, b: "main", s: "main", control: false })
    expect(faultsOf({ expect: linked }, unlinked, S, pair("head", "head"))).toEqual(["the block lost its link"])
    expect(faultsOf({ expect: linked }, unlinked, S)).toEqual(["the block lost its link"])
    expect(faultsOf({ expect: linked }, unlinked, S, pair("main", "main"))).toEqual([])
    expect(faultsOf({ expect: linked }, unlinked, S, pair("head", "main"))).toEqual([])
    expect(faultsOf({ expect: linked }, unlinked, S, { kind: "roll", from: "main", to: "head" })).toEqual([])
  })

  it("reads a scenario main's code refuses as expected only where main runs and every fault is a refusal", () => {
    const fade = { node: "w:6", opacity: 0.25 }
    expect(
      faultsOf({ expect: [{ kept: "opacity" }] }, { ...ended(), faded: { ...fade, refused: "shape" } }, S),
    ).toEqual(["the opacity and its mark were refused (shape)"])
    expect(faultsOf({ expect: [{ kept: "opacity" }] }, { ...ended(), faded: fade }, S)).toEqual([
      "the opacity set with its mark was lost (opacity undefined)",
    ])
    const refused = (code, faults) => ({ ...row("s", code), older: "refuses", faults })
    const mixed = { kind: "pair", a: "main", after: "main", b: "head", s: "head", control: false }
    const verdict = judge([
      refused(mixed, ["tab a cannot read the server's deck", "tab a has 1 edits left waiting (set-aside)"]),
      refused({ kind: "roll", from: "head", to: "main" }, ["threw: main cannot read the deck head stored"]),
      refused(pure("main", false), ["the opacity and its mark were refused (shape)"]),
      refused(pure("head", false), ["tab a cannot read the server's deck"]),
      refused(mixed, ["tab a cannot read the server's deck", "the opacity set with its mark was lost (opacity 1)"]),
      { ...row("t", mixed), faults: ["tab a cannot read the server's deck"] },
      refused(pure("main", false), ["a step was refused: b redraw (refused: no block)"]),
      refused(pure("head", false), ["a step was refused: b redraw (refused: no block)"]),
    ])
    expect(verdict.expected.map((each) => each.pairing)).toEqual([
      "a m, b h, server h",
      "a m, b h, server h",
      "head everywhere, then main everywhere with an edit waiting",
      "a m, b m, server m",
      "a m, b m, server m",
    ])
    expect(verdict.failed.map((each) => `${each.scenario} | ${each.pairing}: ${each.fault}`)).toEqual([
      "s | a h, b h, server h: tab a cannot read the server's deck",
      "s | a m, b h, server h: tab a cannot read the server's deck",
      "s | a m, b h, server h: the opacity set with its mark was lost (opacity 1)",
      "t | a m, b h, server h: tab a cannot read the server's deck",
      "s | a h, b h, server h: a step was refused: b redraw (refused: no block)",
    ])
  })

  it("reads a block main's code detaches as expected only where main runs and every fault is that lost link", () => {
    const detached = (code, faults) => ({ ...row("s", code), older: "detaches", faults })
    const mixed = { kind: "pair", a: "main", after: "main", b: "head", s: "head", control: false }
    const verdict = judge([
      detached(mixed, ["the block lost its link"]),
      detached(pure("head", false), ["the block lost its link"]),
      detached(mixed, ["the block lost its link", "the opacity set with its mark was lost (opacity 1)"]),
      detached(mixed, ["tab a cannot read the server's deck"]),
    ])
    expect(verdict.expected.map((each) => each.pairing)).toEqual(["a m, b h, server h"])
    expect(verdict.failed.map((each) => `${each.pairing}: ${each.fault}`)).toEqual([
      "a h, b h, server h: the block lost its link",
      "a m, b h, server h: the block lost its link",
      "a m, b h, server h: the opacity set with its mark was lost (opacity 1)",
      "a m, b h, server h: tab a cannot read the server's deck",
    ])
  })

  it("compares what a person sees: a deleted layer and revisions are left out", () => {
    const shown = visible({ rev: 9, onces: { a: 1 }, revs: {}, nodes: { b: { rev: 3, x: 1 }, a: { parent: null } } })
    expect(shown).toEqual({ nodes: { b: { x: 1 } } })
    expect(differences({ nodes: { b: { x: 1 } } }, { nodes: { b: { x: 2 } } })).toEqual(["nodes.b.x: tab 1, server 2"])
  })

  it("leaves out a layer inside a deleted frame, which a person cannot see either", () => {
    const nodes = {
      deck: { type: "deck" },
      frame: { parent: null },
      title: { parent: { id: "frame", at: "a0" } },
      text: { parent: { id: "title", at: "a0" } },
      card: { parent: { id: "deck", at: "a1" } },
    }
    expect(Object.keys(visible({ nodes }).nodes)).toEqual(["card", "deck"])
  })

  it("passes this checkout against itself, with the real tabs, server and device", () => {
    const answer = JSON.parse(
      execFileSync(
        process.execPath,
        [
          ".agents/skills/verify-airdesign/bin/edit-pairings.mjs",
          "--main",
          repo,
          "--head",
          repo,
          "--scenario",
          "reload with an undo waiting",
        ],
        { cwd: repo, encoding: "utf8" },
      ),
    )
    expect(answer.failed).toEqual([])
    expect(answer.runs).toBe(20)
  }, 60_000)
})

describe("the pairings box's table", () => {
  const answer = (failed, notes = []) => ({ failed, notes, runs: 190, scenarios: 15 })
  it("passes with the notes, and fails naming the scenario, pairing and steps, with the command for that scenario alone", () => {
    expect(readPairings(answer([], ["fixed: s"]), () => "")).toEqual({
      status: "PASS",
      evidence: "15 scenarios in 190 runs: every pairing ends equal, nothing lost, stored twice or waiting\n  fixed: s",
    })
    const failed = readPairings(
      answer([
        { scenario: "undo", pairing: "a h, b m, server m", fault: "frame lost its radius style link", log: ["a undo"] },
      ]),
      (scenario) => `pnpm prove --set EDITS --only pairings --scenario '${scenario}'`,
    )
    expect(failed.status).toBe("FAIL")
    expect(failed.evidence).toBe(
      "1 failures in 15 scenarios in 190 runs\n  undo | a h, b m, server m: frame lost its radius style link\n    steps: a undo",
    )
    expect(failed.rerun).toBe("pnpm prove --set EDITS --only pairings --scenario 'undo'")
  })

  it("passes a run main's code refuses as its scenario expects, and prints each refusal under expected", () => {
    const expected = [{ scenario: "plant", pairing: "a m, b m, server m", fault: "the mark was refused (shape)" }]
    expect(readPairings({ ...answer([]), expected }, () => "")).toEqual({
      status: "PASS",
      evidence: [
        "15 scenarios in 190 runs: every pairing ends equal, nothing lost, stored twice or waiting",
        "  expected: 1 runs where main's code refuses what its scenario stores or the edit head fixes, or detaches a block head keeps",
        "    plant | a m, b m, server m: the mark was refused (shape)",
      ].join("\n"),
    })
  })
})
