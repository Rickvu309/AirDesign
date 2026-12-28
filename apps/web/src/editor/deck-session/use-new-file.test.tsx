import { readDeckId } from "@airdesign/catalog"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, expect, it, vi } from "vitest"
import { sizeOnAuto } from "@/aira/auto-size"
import { useNewFile } from "./use-new-file"

afterEach(() => vi.unstubAllGlobals())

it.each([
  ["", true],
  ["?product=deck&format=wide", false],
  ["?product=page", true],
  ["?product=page&format=story", false],
])("leaves the size of a file from /s%s on Auto: %s", (search, auto) => {
  const location = new URL(`http://localhost/s${search}`)
  vi.stubGlobal("window", { location, history: { replaceState: vi.fn() } })
  const read = readDeckId(crypto.randomUUID())
  if (!read.ok) throw new Error("A random id is a file's id")
  const { deck } = read
  function Opened() {
    useNewFile(null).asked.arrived?.(deck)
    return null
  }
  renderToStaticMarkup(<Opened />)
  expect(sizeOnAuto(deck)).toBe(auto)
})
