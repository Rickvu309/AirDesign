import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { PNG } from "pngjs"

const canvas = (width, height, ink = 255) => {
  const png = new PNG({ width, height })
  for (let at = 0; at < png.data.length; at += 4) {
    png.data.fill(ink, at, at + 3)
    png.data[at + 3] = 255
  }
  return png
}

export function pairImage(first, second) {
  const left = PNG.sync.read(first)
  const right = PNG.sync.read(second)
  const gutter = 24
  const width = Math.max(left.width, right.width)
  const pair = canvas(width * 2 + gutter, Math.max(left.height, right.height), 235)
  PNG.bitblt(left, pair, 0, 0, left.width, left.height, 0, 0)
  PNG.bitblt(right, pair, 0, 0, right.width, right.height, width + gutter, 0)
  return PNG.sync.write(pair)
}

const pixel = (png, x, y) => (y * png.width + x) * 4
const dark = (png, x, y) => {
  const at = pixel(png, x, y)
  return png.data[at] + png.data[at + 1] + png.data[at + 2] < 540
}

function headline(png) {
  for (let y = 0; y < png.height; y++) for (let x = 0; x < png.width; x++) if (dark(png, x, y)) return y
  throw new Error("Planted pairs need a reference with visible content.")
}

function hasInk(png, y) {
  for (let x = 0; x < png.width; x++) if (dark(png, x, y)) return true
  return false
}

function chartAxis(png) {
  let best = { x: 0, y: 0, width: 0 }
  for (let y = Math.floor(png.height / 2); y < png.height; y++) {
    let start = 0
    for (let x = 0; x <= png.width; x++) {
      const at = pixel(png, x, y)
      const r = png.data[at]
      const g = png.data[at + 1]
      const b = png.data[at + 2]
      if (x < png.width && r > 95 && r < 244 && Math.abs(r - g) < 18 && Math.abs(r - b) < 26) continue
      if (x - start > best.width) best = { x: start, y, width: x - start }
      start = x + 1
    }
  }
  if (best.width < png.width / 8) throw new Error("Planted pairs need a visible horizontal chart axis.")
  return best
}

export function plantedImage(reference, fault) {
  const original = PNG.sync.read(reference)
  const png = PNG.sync.read(reference)
  const { width, height } = png
  const blank = (x, y, w, h) => PNG.bitblt(canvas(w, h, original.data[0]), png, 0, 0, w, h, x, y)
  if (fault === 0 || fault === 1) {
    const y = headline(original)
    let bottom = y
    while (bottom < height && hasInk(png, bottom)) bottom++
    const lineHeight = Math.max(1, bottom - y)
    if (fault === 0) {
      const shift = Math.floor(width / 18)
      blank(0, y, width, lineHeight)
      PNG.bitblt(original, png, 0, y, width - shift, lineHeight, shift, y)
    } else {
      const middle = y + Math.floor(lineHeight / 2)
      blank(0, middle, width, bottom - middle)
    }
  } else if (fault === 2) {
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width / 2; x++) {
        const at = pixel(png, x, y)
        if (png.data[at + 2] - png.data[at] > 40) {
          png.data[at] = png.data[at + 2]
          png.data[at + 2] = 130
        }
      }
  } else {
    const axis = chartAxis(original)
    const shift = Math.floor(height / 38)
    const moved = axis.y - shift
    const half = Math.floor(axis.width / 2)
    blank(axis.x, axis.y - 2, half, 5)
    PNG.bitblt(original, png, axis.x, axis.y, half, 1, axis.x, moved)
  }
  return PNG.sync.write(png)
}

function thumbnail(source, sheet, x, y, width, height) {
  for (let row = 0; row < height; row++)
    for (let col = 0; col < width; col++) {
      const top = Math.floor((row * source.height) / height)
      const bottom = Math.floor(((row + 1) * source.height) / height)
      const left = Math.floor((col * source.width) / width)
      const right = Math.floor(((col + 1) * source.width) / width)
      const count = (bottom - top) * (right - left)
      const target = ((y + row) * sheet.width + x + col) * 4
      for (let channel = 0; channel < 3; channel++) {
        let total = 0
        for (let sy = top; sy < bottom; sy++)
          for (let sx = left; sx < right; sx++) total += source.data[(sy * source.width + sx) * 4 + channel]
        sheet.data[target + channel] = total / count
      }
    }
}

export function contactSheets(folder, names) {
  const across = 3
  const perSheet = 9
  const width = 640
  const height = 360
  const gutter = 12
  const index = ["# Block contact sheets", "", "Read each sheet left to right, then top to bottom.", ""]
  for (let start = 0; start < names.length; start += perSheet) {
    const blocks = names.slice(start, start + perSheet)
    const columns = Math.min(across, blocks.length)
    const rows = Math.ceil(blocks.length / columns)
    const png = canvas(columns * (width + gutter) + gutter, rows * (height + gutter) + gutter, 225)
    const file = `sheet-${String(start / perSheet + 1).padStart(2, "0")}.png`
    blocks.forEach((name, at) => {
      const source = PNG.sync.read(readFileSync(path.join(folder, `${name}.png`)))
      thumbnail(
        source,
        png,
        gutter + (at % columns) * (width + gutter),
        gutter + Math.floor(at / columns) * (height + gutter),
        width,
        height,
      )
    })
    writeFileSync(path.join(folder, file), PNG.sync.write(png))
    index.push(`## [${file}](${file})`, "", ...blocks.map((name) => `- [${name}](${name}.png)`), "")
  }
  writeFileSync(path.join(folder, "sheets.md"), index.join("\n"))
}
