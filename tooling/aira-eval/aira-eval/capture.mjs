import { writeFileSync } from "node:fs"
import { imageDigest, imagesIn } from "./observe.mjs"

function serialNode(node) {
  const { rev: _rev, ...paint } = node
  return paint
}

function slideContent(doom, fold, slide) {
  return [slide, ...doom.descendantsOf(fold, slide.id)].map(serialNode)
}

function visibleLayers(doom, fold, id) {
  return doom
    .childrenOf(fold, id)
    .flatMap((node) => (doom.propOf(node, "hidden") ? [] : [node, ...visibleLayers(doom, fold, node.id)]))
}

function hasContent(doom, node) {
  const kind = doom.layerKind(node)
  if (kind === "text") return (node.text?.chars.trim().length ?? 0) > 0
  const filled = (node.fills?.length ?? 0) > 0 || (node.strokes?.length ?? 0) > 0
  return ["picture", "icon", "line", "path"].includes(kind) || filled || (node.text?.chars.trim().length ?? 0) > 0
}

export async function inspectSlides({ call, deck, before, after, doom, shots }) {
  const original = new Map(
    doom.slidesOf(before.fold).map((slide) => [slide.id, slideContent(doom, before.fold, slide)]),
  )
  const variablesChanged =
    JSON.stringify(doom.deckOf(before.fold)?.theme) !== JSON.stringify(doom.deckOf(after.fold)?.theme)
  const slides = []
  const images = []
  for (const slide of doom.slidesOf(after.fold)) {
    const id = slide.id
    const target = JSON.stringify(id)
    const result = await call({
      deck,
      script: `const { id, problems, measured } = get({ target: ${target} })\nscreenshot({ target: ${target} })\n;({ id, problems, measured })`,
    })
    const data = result.structuredContent
    const image = imagesIn(result)[0]
    if (data.rev !== after.rev || data.result?.id !== id)
      throw new Error(`The get result for ${id} did not match rev ${after.rev}`)
    if (data.screenshots?.[0] !== id || image === undefined)
      throw new Error(`The editor painter did not capture ${id}: ${data.note}`)
    const layers = visibleLayers(doom, after.fold, id)
    const signature = imageDigest(image)
    slides.push({
      id,
      blank: !layers.some((node) => hasContent(doom, node)),
      problems: data.result.measured === false ? null : data.result.problems,
      looked: shots.some((shot) => shot.id === id && shot.hash === signature),
      created: !original.has(id),
      changed:
        variablesChanged || JSON.stringify(original.get(id)) !== JSON.stringify(slideContent(doom, after.fold, slide)),
      text: layers.flatMap((node) => (node.text === undefined ? [] : [node.text.chars])),
    })
    images.push(`data:${image.mimeType};base64,${image.data}`)
  }
  return { slides, images }
}

export async function contactSheet(page, images, file) {
  const png = await page.evaluate(async (urls) => {
    const slides = await Promise.all(
      urls.map(async (url) => {
        const image = new Image()
        image.src = url
        await image.decode()
        return image
      }),
    )
    const columns = 3
    const width = 440
    const height = 248
    const gap = 12
    const out = document.createElement("canvas")
    out.width = columns * (width + gap) + gap
    out.height = Math.ceil(slides.length / columns) * (height + gap) + gap
    const ctx = out.getContext("2d")
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--border").trim()
    ctx.fillRect(0, 0, out.width, out.height)
    for (const [index, image] of slides.entries()) {
      const x = gap + (index % columns) * (width + gap)
      const y = gap + Math.floor(index / columns) * (height + gap)
      const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight)
      const w = image.naturalWidth * scale
      const h = image.naturalHeight * scale
      ctx.drawImage(image, x + (width - w) / 2, y + (height - h) / 2, w, h)
    }
    return out.toDataURL("image/png").split(",")[1]
  }, images)
  writeFileSync(file, Buffer.from(png, "base64"))
}
