import { packageBuild } from "../../../../tooling/shared/package-build.mjs"

const author = { kind: "agent", id: "aira", run: "bench-run" }

async function readOpen(kit, deck, cookie) {
  const doom = await packageBuild(kit.repo, "@airdesign/doom")
  const opened = await kit.post(kit.doomRoutes.open, { deck }, cookie)
  return doom.readFold(opened.json.fold)
}

async function land(kit, deck, cookie, changes, once, counter, phase) {
  const doom = await packageBuild(kit.repo, "@airdesign/doom")
  const { compileIntents, placement, starts } = await packageBuild(kit.repo, "@airdesign/doom", "testing/index.js")
  const fold = await readOpen(kit, deck, cookie)
  const mint = () => doom.nodeId(`g:${(counter.value += 1)}`)
  const compiled = compileIntents(fold, changes, {
    author,
    once,
    mint,
    placement,
    starts,
    ...(phase === undefined ? {} : { phase }),
  })
  if ("refused" in compiled) throw new Error(`bench deck refused ${JSON.stringify(compiled)}`)
  const landed = await kit.post(kit.doomRoutes.edit, { deck, edit: compiled.edit }, cookie)
  if (landed.json.ok !== true) throw new Error(`bench deck not landed ${JSON.stringify(landed.json)}`)
  return compiled.added.map((each) => each.id)
}

export async function boardDeck(kit, cookie, slideCount, deck) {
  const doom = await packageBuild(kit.repo, "@airdesign/doom")
  const { boardDeckIntents } = await packageBuild(kit.repo, "@airdesign/doom", "testing/index.js")
  const counter = { value: 0 }
  const first = doom.slidesOf(await readOpen(kit, deck, cookie))[0].id
  const added = await land(
    kit,
    deck,
    cookie,
    Array.from({ length: slideCount - 1 }, () => ({ op: "insert", kind: "slide" })),
    "bench-slides",
    counter,
    "start",
  )
  const slides = [first, ...added]
  for (let at = 0; at < slides.length; at += 5) {
    const changes = boardDeckIntents(slides.slice(at, at + 5)).flat()
    await land(kit, deck, cookie, changes, `bench-board-${at}`, counter)
  }
  return slides
}

function cardIntents(slide, number, per) {
  return Array.from({ length: per / 2 }, (_, at) => {
    const box = { x: 80 + (at % 9) * 196, y: 120 + Math.floor(at / 9) * 190, w: 170 }
    return [
      {
        op: "insert",
        kind: "shape",
        parent: slide,
        name: `Card ${String(at)}`,
        fill: at % 2 ? "accent1" : "accent2",
        box: { ...box, h: 80 },
      },
      {
        op: "insert",
        kind: "text",
        parent: slide,
        text: `Label ${String(number)}-${String(at)}`,
        textStyle: "caption",
        box: { ...box, y: box.y + 90, h: 40 },
      },
    ]
  }).flat()
}

export async function openFullDeck(kit, slideCount, per) {
  const { cookie } = await kit.signIn()
  await kit.page.goto("/s")
  await kit.page.locator("[data-editor-ready]").waitFor()
  const deck = new URL(kit.page.url()).pathname.slice("/s/".length)
  const doom = await packageBuild(kit.repo, "@airdesign/doom")
  const counter = { value: 0 }
  const first = doom.slidesOf(await readOpen(kit, deck, cookie))[0].id
  const added = await land(
    kit,
    deck,
    cookie,
    Array.from({ length: slideCount - 1 }, () => ({ op: "insert", kind: "slide" })),
    "bench-full-slides",
    counter,
    "start",
  )
  const slides = [first, ...added]
  for (const [number, slide] of slides.entries())
    await land(kit, deck, cookie, cardIntents(slide, number, per), `bench-full-${String(number)}`, counter)
  return { deck, cookie, slides }
}

export async function openBoardDeck(kit, slideCount) {
  const { cookie } = await kit.signIn()
  await kit.page.goto("/s")
  await kit.page.locator("[data-editor-ready]").waitFor()
  const deck = new URL(kit.page.url()).pathname.slice("/s/".length)
  const slides = await boardDeck(kit, cookie, slideCount, deck)
  return { deck, cookie, slides }
}

export async function ready(page, deck) {
  await page.locator(`[data-editor-ready="${deck}"]`).waitFor()
}
