import { describe, expect, it } from "vitest"

import { products } from "@airdesign/doom"

import { guides } from "./index.js"

const consultingCraft = /\bMECE\b|issue.tree|driver.equation|two-by-two|\b2x2\b|matched control|control group|qa-plan/i

const playbooks = {
  deck: [
    "add-exhibit",
    "edit-slides",
    "from-template",
    "interior-concept",
    "new-deck",
    "redesign-deck",
    "restyle",
    "review-deck",
  ],
  page: ["add-exhibit", "edit-slides", "new-ad", "new-page", "restyle", "review-deck"],
}
const slideProducts = ["deck", "page"] as const

describe.each(slideProducts)("guide links on a %s", (product) => {
  const all = guides(product)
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
  it("names only guides that exist", () => {
    for (const each of all)
      for (const linked of linksOf(each.name)) expect(names, `${each.name} names ${linked}`).toContain(linked)
  })

  it("names no guide that only another product has", () => {
    const elsewhere = new Set(products.flatMap((each) => guides(each).map(({ name }) => name)))
    const spans = (markdown: string) => [...markdown.matchAll(/`([a-z0-9-]+)`/g)].map(([, name]) => name!)
    const lost = all.flatMap(({ name, markdown }) =>
      spans(markdown)
        .filter((named) => elsewhere.has(named) && !names.has(named))
        .map((named) => `${name} names ${named}`),
    )
    const propOfAShape = "studio-shapes names outline"
    expect(lost.filter((each) => each !== propOfAShape)).toEqual([])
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

  it("sends each request in air-mode to a playbook this product has", () => {
    expect(inFolder("playbooks").sort()).toEqual(playbooks[product])
    const air = byName.get("air-mode")!.markdown
    const sent = air.slice(air.indexOf("## Pick one playbook"), air.indexOf("\n## Design every"))
    expect([...new Set(namedIn(sent))].sort()).toEqual(playbooks[product])
  })

  it("reaches the kit from a playbook", () => {
    expect(inFolder("playbooks").flatMap(linksOf)).toContain("kit")
  })

  it("keeps consulting craft to the principles", () => {
    for (const each of all.filter((guide) => guide.folder !== "principles"))
      expect(each.markdown, each.name).not.toMatch(consultingCraft)
  })
})

it("leads a film from new-film to each of its other guides", () => {
  const film = guides("motion")
  const [first, ...others] = [...film].sort((one) => (one.name === "new-film" ? -1 : 1))
  expect(first!.folder).toBe("playbooks")
  for (const { name } of others) expect(first!.markdown).toContain(`\`${name}\``)
})

it("sends an ad to new-ad and a menu to new-page, and never names new-deck to a page", () => {
  const page = guides("page")
  const air = page.find(({ name }) => name === "air-mode")!.markdown
  expect(air).toContain(
    "An ad, or anything that sells a product, a shop, an offer, an event or a service → `new-ad`. A flyer with much to read, one-pager, spec sheet, menu, notice or any other page, new or to rework → `new-page`.",
  )
  expect(page.filter(({ markdown }) => markdown.includes("new-deck")).map(({ name }) => name)).toEqual([])
})

it("names pages to a deck only where a file is started, and only the guides that make one", () => {
  const deck = guides("deck")
  const own = new Set(deck.map(({ name }) => name))
  const pageOnly = guides("page").flatMap(({ name }) => (own.has(name) ? [] : [name]))
  expect(pageOnly).toEqual(expect.arrayContaining(["ad", "new-ad", "new-page"]))
  const told = deck.flatMap(({ name, markdown }) =>
    pageOnly
      .filter((each) => markdown.includes(`/${each}\``) || markdown.includes(`\`${each}\``))
      .map((each) => `${name} names ${each}`),
  )
  expect(told.sort()).toEqual(["air-mode names new-ad", "air-mode names new-page", "execute names new-page"])
  expect(deck.find(({ name }) => name === "air-mode")!.markdown).toContain(
    "is a page, not a deck → `page/new-page`, before you make the file.",
  )
})
