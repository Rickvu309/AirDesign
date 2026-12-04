import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"

import { partCatalog, partPage } from "./judge-parts.mjs"
import { packageBuild } from "./package-build.mjs"

const picturesOn = (doom, fold, slide) =>
  doom
    .descendantsOf(fold, slide)
    .flatMap((node) => doom.propOf(node, "fills") ?? [])
    .filter((paint) => paint.kind === "image").length

const loaded = (box) =>
  Promise.all(
    [...box.querySelectorAll('[data-paint="image"]')].map((layer) => {
      const image = new Image()
      image.src = /url\("?(.*?)"?\)/.exec(getComputedStyle(layer).backgroundImage)?.[1] ?? ""
      return image.decode()
    }),
  ).then(() => new Promise((painted) => requestAnimationFrame(() => requestAnimationFrame(painted))))

const picturesPerCall = 10

const addressesIn = (value) => {
  if (typeof value === "string") return value.startsWith("https://") ? [value] : []
  if (typeof value !== "object" || value === null) return []
  return Object.values(value).flatMap(addressesIn)
}

const swapped = (value, assets) => {
  if (typeof value === "string") return assets.get(value) ?? value
  if (Array.isArray(value)) return value.map((each) => swapped(each, assets))
  if (typeof value !== "object" || value === null) return value
  return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, swapped(each, assets)]))
}

const placing = ({ block, props, whole, companion }) =>
  [
    `const S = insert({ kind: "slide" })`,
    `const v = variables({})`,
    `const at = ${String(whole)} ? { x: 0, y: 0 } : { x: v["layout.margin.side"], y: v["layout.region.body.y"] }`,
    ...(companion === undefined
      ? [`insert({ ...${JSON.stringify(props)}, kind: "block", block: ${JSON.stringify(block)}, parent: S, box: at })`]
      : [
          `insert({ ...${JSON.stringify(companion.props)}, kind: "block", block: ${JSON.stringify(companion.block)}, parent: S, box: { ...at, h: ${String(companion.h)} } })`,
          `insert({ ...${JSON.stringify(props)}, kind: "block", block: ${JSON.stringify(block)}, parent: S })`,
        ]),
    "S",
  ].join("\n")

async function storePart({ post, doomRoutes, cookie, deck, doom, opened, catalog, tree, serial }) {
  const fold = doom.readFold(opened.fold)
  const row = [...fold.nodes.values()].find((node) => doom.propOf(node, "type") === "slideRow")
  const last = doom.propOf(doom.childrenOf(fold, row.id).at(-1), "parent")?.at ?? null
  const {
    edit,
    ids,
    slides: [slide],
  } = doom.doomFromTree({ theme: catalog.theme, size: catalog.size, slides: [{ children: [tree] }] })
  const sameRow = edit.writes.find(({ node, prop }) => node === slide && prop === "parent").value.id
  const mint = (node) => doom.nodeId(`q${serial}:${node.split(":")[1]}`)
  const remap = (end) => ("node" in end ? { ...end, node: mint(end.node) } : end)
  const writes = edit.writes
    .filter(({ node }) => node !== ids.deck && node !== sameRow)
    .map(({ node, prop, value }) => {
      if (prop === "parent")
        value =
          value.id === sameRow ? { id: row.id, at: doom.orderKeyBetween(last, null) } : { ...value, id: mint(value.id) }
      if (prop === "geometry" && value.kind === "line")
        value = { ...value, start: remap(value.start), end: remap(value.end) }
      return { node: mint(node), prop, value }
    })
  const landed = await post(
    doomRoutes.edit,
    {
      deck,
      edit: { once: `judge-part-${serial}`, author: { kind: "person", id: "judge" }, writes },
    },
    cookie,
  )
  if (!landed.json.ok)
    throw new Error(`${tree.name}: part page edit refused ${JSON.stringify(landed.json).slice(0, 500)}`)
  return mint(slide)
}

export default async function drive(kit) {
  const { signIn, page, note, expect, repo, post, doomRoutes } = kit
  const { blocks, format, styles, out, parts = [] } = JSON.parse(process.env.JUDGE_SHOTS)
  const taste = await packageBuild(repo, "@airdesign/taste")
  const { size } = taste.formats.find(({ name }) => name === format)
  const slideSize = { width: size.w, height: size.h }
  const { connectOutsideAgent } = await import(`${repo}/.agents/skills/verify-airdesign/journeys/aira-panel.mjs`)
  const doom = await packageBuild(repo, "@airdesign/doom")
  mkdirSync(out, { recursive: true })
  await page.setViewportSize({ width: 2600, height: 1500 })
  const catalog = parts.length ? await partCatalog(repo) : undefined
  const addressed = parts.length
    ? (await packageBuild(repo, "@airdesign/taste", "testing/sample-pictures.js")).addressed
    : undefined
  for (const style of styles) {
    const { cookie } = await signIn()
    const call = await connectOutsideAgent(kit, cookie, "Claude Code")
    const requested = [
      ...blocks.filter((block) => block.images[style] !== undefined),
      ...parts.map(({ name, image }) => ({ part: name, images: { [style]: image } })),
    ]
    const deckSize = parts.length ? 8 : Math.floor(doom.limits.slides / 2)
    for (let at = 0; at < requested.length; at += deckSize) {
      const { deck } = await call("execute", {
        script: `createDeck({ name: "Judge ${style}", style: "${style}", format: "${format}" })`,
      })
      const stored = async (props, rawTree = false) => {
        const addresses = [...new Set(addressesIn(props))]
        if (addresses.length === 0 || (!rawTree && addresses.length <= picturesPerCall)) return props
        const assets = new Map()
        for (let at = 0; at < addresses.length; at += picturesPerCall) {
          const chunk = addresses.slice(at, at + picturesPerCall)
          const script = [
            `const S = insert({ kind: "slide" })`,
            ...chunk.map(
              (image, index) =>
                `insert({ kind: "picture", parent: S, fill: { image: ${JSON.stringify(image)} }, box: { x: ${String(index * 100)}, y: 0, w: 80, h: 40 } })`,
            ),
            "S",
          ].join("\n")
          const loaded = await call("execute", { deck, script })
          expect(loaded.ok, `pictures for ${style}: ${JSON.stringify(loaded).slice(0, 500)}`).toBe(true)
          const fold = doom.readFold((await post(doomRoutes.open, { deck }, cookie)).json.fold)
          doom.childrenOf(fold, loaded.result).forEach((shape, index) => {
            const paint = (doom.propOf(shape, "fills") ?? []).find((each) => each.kind === "image")
            if (paint !== undefined) assets.set(chunk[index], paint.asset)
          })
          await call("execute", { deck, script: `remove({ target: ${JSON.stringify(loaded.result)} })` })
        }
        return swapped(props, assets)
      }
      const slides = []
      for (const placed of requested.slice(at, at + deckSize)) {
        if (placed.part !== undefined) {
          const props = await stored(addressed(catalog.examples.get(placed.part) ?? {}), true)
          const tree = partPage(catalog, placed.part, props)
          const opened = (await post(doomRoutes.open, { deck }, cookie)).json
          const serial = at + slides.length
          const slide = await storePart({ post, doomRoutes, cookie, deck, doom, opened, catalog, tree, serial })
          slides.push({ slide, image: placed.images[style] })
          continue
        }
        const landed = await call("execute", {
          deck,
          script: placing({ ...placed, props: await stored(placed.props) }),
        })
        expect(landed.ok, `${placed.block} in ${style}: ${JSON.stringify(landed).slice(0, 500)}`).toBe(true)
        slides.push({ slide: landed.result, image: placed.images[style] })
      }
      const opened = await post(doomRoutes.open, { deck }, cookie)
      const fold = doom.readFold(opened.json.fold)
      const order = doom.slidesOf(fold).map((slide) => slide.id)
      await page.goto(`/s/${deck}`)
      await page.locator(`[data-editor-ready="${deck}"]`).waitFor({ timeout: 60_000 })
      const canvas = page.locator("[data-canvas-stage]")
      const paint = canvas.locator("[data-slide-box] [data-slide-paint]")
      const thumbs = page.locator("[data-slide-thumb]")
      await expect(thumbs).toHaveCount(order.length, { timeout: 60_000 })
      for (const { slide, image } of slides) {
        await thumbs.nth(order.indexOf(slide)).click()
        await canvas.focus()
        await page.keyboard.press("Shift+Digit0")
        await page.mouse.move(5, 5)
        await expect(page.locator("[data-fonts-pending], [data-font-pending]")).toHaveCount(0, { timeout: 30_000 })
        await expect(paint.locator('[data-paint="image"]')).toHaveCount(picturesOn(doom, fold, slide), {
          timeout: 60_000,
        })
        await paint.evaluate(loaded)
        await expect(paint).toHaveCSS("width", `${slideSize.width}px`)
        const box = await paint.boundingBox()
        expect(
          box && [box.x % 1, box.y % 1, box.width, box.height],
          `${image}: slide paint must align to whole CSS pixels at its native size`,
        ).toEqual([0, 0, slideSize.width, slideSize.height])
        writeFileSync(path.join(out, image), await paint.screenshot({ scale: "css", animations: "disabled" }))
      }
      note(`${style}: deck ${deck}, ${String(slides.length)} slides`)
    }
  }
}
