import { describe, expect, it } from "vitest"

import { guides } from "./index.js"

const all = guides()
const byName = new Map(all.map((each) => [each.name, each]))
const names = new Set(byName.keys())
const families = new Set([...names].map((name) => name.split("/")[0]!))

function namedIn(markdown: string): string[] {
  const prose = markdown.replace(/^```[\s\S]*?^```/gm, "")
  return [...prose.matchAll(/`([a-z0-9-]+(?:\/[a-z0-9-]+)?)`/g)]
    .map(([, name]) => name!)
    .filter((name) => families.has(name.split("/")[0]!))
}

const linksOf = (name: string) =>
  namedIn(byName.get(name)!.markdown).map((linked) => (linked.startsWith("kit/") ? "kit" : linked))

function reachedFrom(start: string): Set<string> {
  const reached = new Set([start])
  const queue = [start]
  for (let name = queue.shift(); name !== undefined; name = queue.shift())
    for (const next of linksOf(name).filter((linked) => names.has(linked) && !reached.has(linked))) {
      reached.add(next)
      queue.push(next)
    }
  return reached
}

const inFolder = (folder: string) => all.filter((each) => each.folder === folder).map((each) => each.name)
const consultingCraft = /\bMECE\b|issue.tree|driver.equation|two-by-two|\b2x2\b|matched control|control group|qa-plan/i

describe("guide links", () => {
  it("names only guides that exist", () => {
    for (const each of all)
      for (const linked of linksOf(each.name)) expect(names, `${each.name} names ${linked}`).toContain(linked)
  })

  it("names every playbook, principle and rule in air-mode itself, and leaves recipes to their indexes", () => {
    const named = new Set(linksOf("air-mode"))
    const core = all.filter((each) => ["playbooks", "principles", "rules"].includes(each.folder))
    expect(core.map((each) => each.name).filter((name) => !named.has(name))).toEqual([])
    expect([...named].filter((name) => /^(study|product|mechanism|archetype|studio)-/.test(name))).toEqual([])
  })

  it("reaches every guide from air-mode by following the names in it, but the admin guide only admins are told of", () => {
    const reached = reachedFrom("air-mode")
    expect([...names].filter((name) => !reached.has(name))).toEqual(inFolder("admin"))
    expect(inFolder("admin").filter((name) => reached.has(name))).toEqual([])
  })

  it("sends each request in air-mode to one of the eight playbooks", () => {
    expect(inFolder("playbooks").sort()).toEqual(
      [
        "add-exhibit",
        "edit-slides",
        "from-template",
        "interior-concept",
        "new-deck",
        "redesign-deck",
        "restyle",
        "review-deck",
      ].sort(),
    )
  })

  it("reaches the kit from a playbook", () => {
    expect(inFolder("playbooks").flatMap(linksOf)).toContain("kit")
  })

  it("keeps consulting craft to the principles", () => {
    for (const each of all.filter((guide) => guide.folder !== "principles"))
      expect(each.markdown, each.name).not.toMatch(consultingCraft)
  })
})
