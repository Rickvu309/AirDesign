#!/usr/bin/env node
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { openBrowser } from "../../verify-airdesign/bin/browser.mjs"
import { pageWidth, toHtml, toMarkdown } from "../logic/page.mjs"
import { drawPicture, pictureFaults } from "../logic/picture.mjs"
import { readTree } from "../logic/tree.mjs"

const usage = "show-airdesign logic <tree.json> [--out dir]"
const interFile = "apps/web/node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2"

export function interCss(repo) {
  const file = path.join(repo, interFile)
  if (!existsSync(file)) return ""
  const data = readFileSync(file).toString("base64")
  return `@font-face{font-family:"Inter Variable";font-weight:100 900;src:url(data:font/woff2;base64,${data}) format("woff2")}`
}

const topLevel = (cwd) => {
  try {
    return execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8", stdio: "pipe" }).trim()
  } catch {
    return undefined
  }
}

export const repoOf = (cwd) => topLevel(cwd) ?? topLevel(path.dirname(fileURLToPath(import.meta.url)))

const imageTypes = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
}

export function localImages(tree, repo) {
  const refs = []
  const walk = (node) => {
    for (const piece of node.evidence ?? []) refs.push(piece.ref)
    for (const child of node.children ?? []) walk(child)
  }
  walk(tree)
  const images = {}
  for (const ref of refs) {
    const type = imageTypes[path.extname(ref).toLowerCase()]
    if (type === undefined || /^https:\/\//.test(ref)) continue
    const full = path.resolve(repo, ref.replace(/^~(?=\/)/, os.homedir()))
    if (existsSync(full)) images[ref] = `data:${type};base64,${readFileSync(full).toString("base64")}`
  }
  return images
}

export function resolverFor(repo) {
  return (ref) => {
    if (/^https:\/\/\S+$/.test(ref)) return true
    const [, file, line] = ref.replace(/#.*$/, "").match(/^(.+?)(?::(\d+))?$/) ?? []
    if (file === undefined) return false
    const full = path.resolve(repo, file.replace(/^~(?=\/)/, os.homedir()))
    if (!existsSync(full) || !statSync(full).isFile()) return false
    if (line === undefined) return true
    return Number(line) >= 1 && Number(line) <= readFileSync(full, "utf8").split("\n").length
  }
}

async function renderPng(html, file) {
  const browser = await openBrowser()
  try {
    const page = await browser.newPage({ viewport: { width: pageWidth, height: 800 }, deviceScaleFactor: 2 })
    await drawPicture(page, html)
    await page.locator("main").screenshot({ path: file })
    return await pictureFaults(page)
  } finally {
    await browser.close()
  }
}

async function main(args) {
  const [input, flag, outDir] = args
  if (input === undefined || !existsSync(input)) throw new Error(`name a tree file: ${usage}`)
  if (flag !== undefined && (flag !== "--out" || outDir === undefined)) throw new Error(usage)
  const repo = repoOf(process.cwd())
  const { tree, refusals } = readTree(JSON.parse(readFileSync(input, "utf8")), { resolves: resolverFor(repo) })
  if (tree === null) {
    console.log(JSON.stringify({ refusals }, null, 2))
    process.exitCode = 1
    return
  }
  const out = path.resolve(outDir ?? path.dirname(input))
  mkdirSync(out, { recursive: true })
  const name = path.basename(input, ".json")
  const files = {
    md: path.join(out, `${name}.md`),
    html: path.join(out, `${name}.html`),
    png: path.join(out, `${name}.png`),
  }
  const html = toHtml(tree, interCss(repo), localImages(tree, repo))
  writeFileSync(files.md, toMarkdown(tree))
  writeFileSync(files.html, html)
  const faults = await renderPng(html, files.png)
  console.log(JSON.stringify({ verdict: tree.verdict, files, faults }, null, 2))
  if (faults.length > 0) process.exitCode = 1
}

const invoked = process.argv[1] !== undefined && existsSync(process.argv[1])
if (invoked && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2))
