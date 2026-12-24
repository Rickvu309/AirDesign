import path from "node:path"
import { describe, expect, it } from "vitest"

import { pageFormats } from "../../../../packages/catalog/src/page-format.ts"
import { loadTask } from "../../src/task.ts"
import type { Ask } from "../deck-bench/deck.ts"
import {
  createBody,
  createPath,
  facts,
  formatOf,
  readPage,
  readScript,
  shotFile,
  type PageRead,
  type Started,
} from "./page.ts"

type Create = { readonly path: string; readonly read: (body: unknown) => unknown }

const catalog = "@airdesign/catalog"
const { doomRoutes } = (await import(catalog)) as { readonly doomRoutes: { readonly create: Create } }

const started: Started = { deck: "page1", format: "a4", size: { w: 1414, h: 2000 } }
const file: NonNullable<PageRead["file"]> = {
  product: "page",
  size: { w: 1414, h: 2000 },
  pages: [{ id: "s:3", layers: 6, words: 4 }],
  findings: { clean: true, findings: [] },
}
const good: PageRead = { started, decks: ["page1"], file }

const missing = (read: PageRead) =>
  Object.entries(facts).flatMap(([name, fact]) => {
    const said = fact(read)
    return said === undefined ? [] : [`${name}: ${said}`]
  })

describe("the page bench task", () => {
  it("has a page format for every brief, and briefs for every page format", () => {
    const { briefs = {} } = loadTask(path.join(import.meta.dirname, "task.json"))
    expect(Object.keys(briefs)).toHaveLength(10)
    expect(new Set(Object.keys(briefs).map(formatOf))).toEqual(new Set(pageFormats))
  })

  it("names the formats a page has when a brief starts with none of them", () => {
    expect(() => formatOf("banner-spring-sale")).toThrow("portrait, square, story, a4, poster")
    expect(() => formatOf("a4x-menu")).toThrow('brief "a4x-menu"')
  })

  it("asks for the page as the server's create route reads it", () => {
    expect(createPath).toBe(doomRoutes.create.path)
    expect(doomRoutes.create.read(createBody("page1", "story"))).toEqual({
      ok: true,
      deck: "page1",
      product: "page",
      format: "story",
    })
  })

  it("passes a finished page, and reads it from the file the run started with", async () => {
    const asked: unknown[] = []
    const ask: Ask = async (name, args) => {
      asked.push(args["deck"] ?? name)
      return args["script"] === readScript
        ? { structuredContent: { ok: true, result: file } }
        : { structuredContent: { ok: true, decks: [{ deck: "other" }, { deck: "page1" }] } }
    }
    const read = await readPage(ask, started)
    expect(asked).toEqual(["airdesign_get_app_state", "page1"])
    expect(read.file).toEqual(file)
    expect(missing(good)).toEqual([])
    expect(missing(read)).toEqual(["same file: the person has 2 files, not 1"])
  })

  it("fails every fact when the file is gone", async () => {
    const ask: Ask = async () => ({ structuredContent: { ok: true, decks: [{ deck: "other" }] } })
    expect(missing(await readPage(ask, started))).toEqual([
      "same file: the page file the run started with is gone",
      "format kept: there is no page file to read",
      "no blank page: there is no page file to read",
      "clean findings: there is no page file to read",
    ])
  })

  it("fails a page turned into a deck or another size", () => {
    expect(missing({ ...good, file: { ...file, product: "deck" } })).toEqual([
      "format kept: the file is a deck, not a page",
    ])
    expect(missing({ ...good, file: { ...file, size: { w: 1920, h: 1080 } } })).toEqual([
      "format kept: the page is 1920 by 1080, not the 1414 by 2000 of a4",
    ])
  })

  it("fails a page nothing was put on, whose findings are clean", () => {
    const pages = [...file.pages, { id: "s:9", layers: 0, words: 0 }]
    expect(missing({ ...good, file: { ...file, pages } })).toEqual(["no blank page: nothing is on page 2"])
    expect(missing({ ...good, file: { ...file, pages: [] } })).toEqual(["no blank page: the file has no page"])
    const shapeOnly = [{ id: "s:3", layers: 1, words: 0 }]
    expect(missing({ ...good, file: { ...file, pages: shapeOnly } })).toEqual(["no blank page: no words are on page 1"])
  })

  it("prints each finding left, how many more there are and what went unchecked", () => {
    const findings = {
      clean: false,
      findings: [{ code: "overflow", node: "m:4", note: "Text is 40 px taller than its box." }],
      more: { contrast: 2 },
      note: "Pictures went unchecked.",
    }
    expect(missing({ ...good, file: { ...file, findings } })).toEqual([
      'clean findings: findings() is not clean\noverflow m:4: Text is 40 px taller than its box.\nmore: {"contrast":2}\nPictures went unchecked.',
    ])
  })

  it("keeps the first page's picture under the name the judge reads", () => {
    expect([0, 1].map(shotFile)).toEqual(["slide.jpg", "slide-02.jpg"])
  })
})
