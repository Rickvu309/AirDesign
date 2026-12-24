import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { runPoppler } from "./browser.mjs"

const tools = path.join(os.homedir(), ".cache/pptx-tools")
export const judgeDll = process.env.AIRDESIGN_PPTX_JUDGE ?? path.join(tools, "judge/PptxJudge.dll")
const dotnet = [path.join(os.homedir(), ".dotnet/dotnet"), "dotnet"]
const soffice = [path.join(tools, "bin/soffice"), "soffice"]

const first = (candidates) => candidates.find((each) => !each.includes("/") || existsSync(each))
const pngSignature = "89504e470d0a1a0a"

const brief = (error) =>
  String(error?.stderr ?? error?.message ?? error)
    .trim()
    .split("\n")
    .at(-1)
    .slice(0, 200)

export function pdfPicture(file, run = runPoppler) {
  const info = String(run("pdfinfo", [file], { encoding: "utf8" }))
  const pages = Number(/^Pages:\s+(\d+)/m.exec(info)?.[1] ?? 0)
  if (pages < 1) return { valid: false, why: "pdfinfo reads no page" }
  const stem = file.replace(/\.pdf$/, "-page")
  run("pdftoppm", ["-png", "-r", "96", "-singlefile", "-f", "1", "-l", "1", file, stem])
  const size = /^Page size:\s+([\d.]+) x ([\d.]+) pts/m.exec(info)
  return {
    valid: true,
    picture: `${stem}.png`,
    why: `${String(pages)} page${pages === 1 ? "" : "s"}`,
    ...(size && { points: { w: Number(size[1]), h: Number(size[2]) } }),
  }
}

export function pngValid(file, read = readFileSync) {
  const head = read(file).subarray(0, 8).toString("hex")
  return head === pngSignature ? { valid: true, picture: file, why: "a PNG" } : { valid: false, why: "not a PNG file" }
}

export function judgePptx(files, { exec = execFileSync, dll = judgeDll, present = existsSync } = {}) {
  const all = (result) => new Map(files.map((file) => [file, result]))
  if (files.length === 0) return new Map()
  if (!present(dll))
    return all({
      valid: false,
      why: `the Open XML validator is missing at ${dll}; build it with bash tooling/cloud/pptx-judge.sh`,
    })
  let lines
  try {
    lines = String(exec(first(dotnet), [dll, ...files], { encoding: "utf8", maxBuffer: 1 << 26 }))
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line))
  } catch (error) {
    return all({ valid: false, why: `the validator did not run: ${brief(error)}` })
  }
  return new Map(
    files.map((file, at) => {
      const said = lines[at]
      if (said === undefined) return [file, { valid: false, why: "the validator said nothing about it" }]
      if (said.opened !== "ok") return [file, { valid: false, why: `does not open: ${said.opened}` }]
      if (said.list.length > 0)
        return [
          file,
          { valid: false, why: `${String(said.list.length)} validator errors, first: ${said.list[0].slice(0, 160)}` },
        ]
      return [file, { valid: true, why: "Open XML validator: 0 errors" }]
    }),
  )
}

export function pptxPictures(files, { exec = execFileSync, profile, poppler = runPoppler } = {}) {
  const pictures = new Map()
  const byFolder = Map.groupBy(files, (file) => path.dirname(file))
  for (const [folder, group] of byFolder) {
    const dir = path.join(folder, "pptx-render")
    mkdirSync(dir, { recursive: true })
    let failed
    try {
      exec(
        first(soffice),
        ["--headless", `-env:UserInstallation=file://${profile}`, "--convert-to", "pdf", "--outdir", dir, ...group],
        { stdio: ["ignore", "pipe", "pipe"], timeout: 300_000 },
      )
    } catch (error) {
      failed = `LibreOffice did not render it: ${brief(error)}`
    }
    for (const file of group) {
      const pdf = path.join(dir, `${path.basename(file, ".pptx")}.pdf`)
      if (!existsSync(pdf)) pictures.set(file, { why: failed ?? "LibreOffice wrote no PDF" })
      else
        try {
          pictures.set(file, { picture: pdfPicture(pdf, poppler).picture })
        } catch (error) {
          pictures.set(file, { why: `the LibreOffice PDF does not render: ${brief(error)}` })
        }
    }
  }
  return pictures
}

export function readExports(files, options = {}) {
  const read = new Map()
  const pptx = files.filter(({ view }) => view === "pptx").map(({ file }) => file)
  const judged = judgePptx(pptx, options)
  const drawn = pptxPictures(pptx, options)
  for (const { view, file } of files) {
    try {
      if (view === "pdf") read.set(file, pdfPicture(file, options.poppler))
      else if (view === "png") read.set(file, pngValid(file))
      else if (view === "pptx") {
        const picture = drawn.get(file)
        const valid = judged.get(file)
        read.set(file, {
          ...valid,
          picture: picture.picture,
          why: picture.picture ? valid.why : `${valid.why}; ${picture.why}`,
        })
      }
    } catch (error) {
      read.set(file, { valid: false, why: brief(error) })
    }
  }
  return read
}
