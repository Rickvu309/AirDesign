import { afterEach, describe, expect, it, vi } from "vitest"
import file from "./catalog.json" with { type: "json" }
import * as full from "./catalog.js"

function gatedCatalog() {
  let open: () => void = () => {}
  let refuse: () => void = () => {}
  const gate = new Promise<void>((resolve, reject) => {
    open = resolve
    refuse = () => reject(new Error("offline"))
  })
  const factory = vi.fn(async () => {
    await gate
    return { default: file }
  })
  vi.resetModules()
  vi.doMock("./catalog.json", factory)
  return { open, refuse, factory, onDemand: import("./catalog-on-demand.js") }
}

afterEach(() => {
  vi.doUnmock("./catalog.json")
  vi.resetModules()
})

describe("the browser's font catalog", () => {
  it("has the same names as the full catalog", async () => {
    const { open, onDemand } = gatedCatalog()
    open()
    const loaded = await onDemand
    expect(Object.keys(loaded).sort()).toEqual(Object.keys(full).sort())
    const same: typeof full = loaded
    expect(same).toBe(loaded)
  })

  it("knows no family until the catalog arrives, then answers as the full catalog does", async () => {
    const { open, onDemand } = gatedCatalog()
    const catalog = await onDemand
    expect(catalog.fontCatalogLoaded()).toBe(false)
    expect(catalog.catalogFamily("Lora")).toBeUndefined()
    expect(catalog.fontRevision).toBe("")
    open()
    await catalog.loadFontCatalog()
    expect(catalog.fontCatalogLoaded()).toBe(true)
    expect(catalog.fontRevision).toBe(full.fontRevision)
    for (const name of ["Lora", "geist", "Liberation Sans Narrow", "Playfair Display", "Not A Font"])
      expect(catalog.catalogFamily(name)).toEqual(full.catalogFamily(name))
  })

  it("calls a typeface the same before and after the catalog arrives", async () => {
    const { open, onDemand } = gatedCatalog()
    vi.doMock("./catalog.js", async () => onDemand)
    const { servedFontName } = await import("./family.js")
    const names = ["Lora", "Arial Narrow", "Calibri Light", "Montserrat SemiBold", "Inter Black"]
    const before = names.map(servedFontName)
    open()
    await (await onDemand).loadFontCatalog()
    expect(before).toEqual(names.map(servedFontName))
    vi.doUnmock("./catalog.js")
  })

  it("asks again after a failed load", async () => {
    const { refuse, factory, onDemand } = gatedCatalog()
    const catalog = await onDemand
    refuse()
    await expect(catalog.loadFontCatalog()).rejects.toThrow()
    expect(catalog.fontCatalogLoaded()).toBe(false)
    factory.mockResolvedValueOnce({ default: file })
    await catalog.loadFontCatalog()
    expect(catalog.catalogFamily("Lora")?.family).toBe("Lora")
  })
})
