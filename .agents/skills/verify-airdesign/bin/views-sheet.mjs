import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { openBrowser } from "./browser.mjs"

export function tileSizes(sizes, tallest) {
  const scale = tallest / Math.max(...sizes.map(({ h }) => h))
  return sizes.map(({ w, h }) => ({ w: Math.round(w * scale), h: Math.round(h * scale) }))
}

const twoAcross = `
body{display:grid;grid-template-columns:max-content max-content;column-gap:40px}h1,h1+.row{grid-column:1/-1}`

const pageCss = (tiles, allNew) => {
  const columns = tiles.map(({ w }) => `${String(w)}px`).join(" ")
  return `
body{width:max-content}.side{grid-template-columns:${columns};gap:16px}img,.empty div,.fresh div{aspect-ratio:auto;outline:1px solid #ddd}
.row{grid-template-columns:150px ${allNew ? "110px" : "max-content"} max-content;gap:20px}.none{color:#555}${allNew ? twoAcross : ""}`
}

const mime = (file) => (/\.jpe?g$/i.test(file) ? "image/jpeg" : "image/png")
export const dataOf = (file) => `data:${mime(file)};base64,${readFileSync(file).toString("base64")}`

function pixelDifference([a, b]) {
  const load = (src) =>
    new Promise((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = () => reject(new Error("a picture does not decode"))
      image.src = src
    })
  const pixels = (image) => {
    const canvas = new OffscreenCanvas(image.naturalWidth, image.naturalHeight)
    const context = canvas.getContext("2d")
    context.drawImage(image, 0, 0)
    return context.getImageData(0, 0, image.naturalWidth, image.naturalHeight).data
  }
  return Promise.all([load(a), load(b)]).then(([left, right]) => {
    const size = (image) => `${String(image.naturalWidth)}x${String(image.naturalHeight)}`
    if (size(left) !== size(right)) return { same: false, size: `${size(left)} against ${size(right)}` }
    const one = pixels(left)
    const two = pixels(right)
    let changed = 0
    let [x0, y0, x1, y1] = [left.naturalWidth, left.naturalHeight, -1, -1]
    for (let at = 0; at < one.length; at += 4) {
      if (
        one[at] === two[at] &&
        one[at + 1] === two[at + 1] &&
        one[at + 2] === two[at + 2] &&
        one[at + 3] === two[at + 3]
      )
        continue
      const [x, y] = [(at / 4) % left.naturalWidth, Math.floor(at / 4 / left.naturalWidth)]
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
      if (
        Math.abs(one[at] - two[at]) > 8 ||
        Math.abs(one[at + 1] - two[at + 1]) > 8 ||
        Math.abs(one[at + 2] - two[at + 2]) > 8 ||
        Math.abs(one[at + 3] - two[at + 3]) > 8
      )
        changed += 1
    }
    const where = x1 < 0 ? undefined : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
    return { same: changed === 0, share: changed / (one.length / 4), where }
  })
}

export async function comparePictures(pairs, browser) {
  const page = await browser.newPage()
  try {
    const results = []
    for (const [before, after] of pairs) {
      try {
        results.push(await page.evaluate(pixelDifference, [dataOf(before), dataOf(after)]))
      } catch (error) {
        results.push({ same: false, error: String(error?.message ?? error).split("\n")[0] })
      }
    }
    return results
  } finally {
    await page.close()
  }
}

const escape = (text) =>
  String(text).replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char])

const tallestTile = 480

export function sheetHtml({ rows, styles, labels, sheetDir, pages }) {
  const tiles = pages && tileSizes(pages, tallestTile)
  const sized = (at) => (tiles ? ` style="width:${String(tiles[at].w)}px;height:${String(tiles[at].h)}px"` : "")
  const allNew = tiles !== undefined && rows.every((row) => row.before.every((cell) => cell.fresh))
  const tile = (cell, at) =>
    cell.picture
      ? `<figure><img src="${escape(path.relative(sheetDir, cell.picture))}"${sized(at)}><figcaption>${escape(cell.caption)}</figcaption></figure>`
      : `<figure class="${cell.fresh ? "fresh" : "empty"}"><div${sized(at)}>${escape(cell.text)}</div><figcaption>${escape(cell.caption)}</figcaption></figure>`
  const side = (cells) => `<div class="side">${cells.map(tile).join("")}</div>`
  const row = (each) =>
    `<div class="row"><div class="name">${escape(each.title)}<small>${escape(each.verdict)}</small></div>${allNew ? `<div class="none">${escape(each.before[0].text)}</div>` : side(each.before)}${side(each.after)}</div>`
  return `<!doctype html><meta charset="utf-8"><style>
body{margin:0;padding:16px;font:13px system-ui,sans-serif;background:#fff;color:#111}
h1{font-size:15px;margin:0 0 12px}
.row{display:grid;grid-template-columns:150px 1fr 1fr;gap:12px;align-items:start;border-top:1px solid #ddd;padding:8px 0}
.name{font-weight:600}.name small{display:block;font-weight:400;color:#555;margin-top:4px}
.side{display:grid;grid-template-columns:repeat(${String(styles.length)},1fr);gap:6px}
figure{margin:0}img{width:100%;aspect-ratio:16/9;object-fit:contain;background:#f4f4f4;display:block}
.empty div{aspect-ratio:16/9;background:#fbeaea;color:#8a1c1c;padding:6px;box-sizing:border-box;overflow:hidden;font-size:11px}
.fresh div{aspect-ratio:16/9;background:#f1f1f1;color:#555;padding:6px;box-sizing:border-box;overflow:hidden;font-size:11px}
figcaption{font-size:11px;color:#444;margin-top:2px}.head{font-weight:600}${tiles ? pageCss(tiles, allNew) : ""}
</style><h1>${escape(labels.title)}</h1>
<div class="row"><div></div><div class="head">${escape(labels.before)}</div><div class="head">${escape(labels.after)}</div></div>
${rows.map(row).join("\n")}`
}

export async function drawSheet({ rows, styles, labels, out, pages }) {
  const html = path.join(out, "views.html")
  writeFileSync(html, sheetHtml({ rows, styles, labels, sheetDir: out, pages }))
  const browser = await openBrowser()
  try {
    const page = await browser.newPage({ viewport: { width: 2400, height: 900 } })
    await page.goto(pathToFileURL(html).href)
    await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode().catch(() => undefined))))
    const file = path.join(out, "views.png")
    if (pages) await page.locator("body").screenshot({ path: file })
    else await page.screenshot({ path: file, fullPage: true })
    return file
  } finally {
    await browser.close()
  }
}
