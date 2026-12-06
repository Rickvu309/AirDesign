import { describe, expect, it } from "vitest"

type Fs = {
  globSync(pattern: string, options: { readonly cwd: string }): readonly string[]
  readFileSync(path: string, encoding: "utf8"): string
}

const sources: Readonly<Record<string, string>> = import.meta.glob(
  ["./**/*.{ts,tsx}", "!./**/*.test.{ts,tsx}", "!./**/*.spec.{ts,tsx}"],
  { query: "?raw", import: "default", eager: true },
)

const hasVariant = /(?<![\w-])(?:group-|peer-)?has-[^\s"'`]*:|\[[^\]\s]*:has\(/

function withoutPrint(css: string): string {
  let kept = ""
  let at = 0
  for (let start = css.indexOf("@media print", at); start !== -1; start = css.indexOf("@media print", at)) {
    kept += css.slice(at, start)
    let depth = 0
    let end = css.indexOf("{", start)
    for (; end < css.length; end += 1) {
      if (css[end] === "{") depth += 1
      if (css[end] === "}" && (depth -= 1) === 0) break
    }
    at = end + 1
  }
  return kept + css.slice(at)
}

describe("the app's styles never use :has()", () => {
  it("keeps :has() out of every stylesheet the screen applies", async () => {
    const fsName = "node:fs"
    const fs = (await import(fsName)) as Fs
    const repo = new URL("../../../", import.meta.url).pathname
    const sheets = ["apps/web/src/**/*.css", "packages/theme/src/**/*.css"].flatMap((pattern) =>
      fs.globSync(pattern, { cwd: repo }).map((path) => [path, fs.readFileSync(`${repo}${path}`, "utf8")] as const),
    )
    expect(sheets.length).toBeGreaterThan(5)
    const found = sheets
      .filter(([, css]) => withoutPrint(css).includes(":has("))
      .map(([path]) => `${path}: style the element that changes, or mark its holder with a data attribute`)
    expect(found).toEqual([])
  })

  it("keeps Tailwind has- variants out of class names", () => {
    const found = Object.entries(sources)
      .filter(([, text]) => hasVariant.test(text))
      .map(([path]) => `${path}: style the element that changes, or mark its holder with a data attribute`)
    expect(found).toEqual([])
  })

  it("reads print-only rules apart from the rest", () => {
    expect(withoutPrint("a{}@media print{html:has(x){b:c}y{d:e}}z:has(w){}")).toBe("a{}z:has(w){}")
    expect(hasVariant.test('"px-2 has-data-[icon=inline-end]:pr-2"')).toBe(true)
    expect(hasVariant.test('"group-has-[:focus-visible]/field-label:ring-0"')).toBe(true)
    expect(hasVariant.test('"[&:has(svg)]:pl-2"')).toBe(true)
    expect(hasVariant.test('querySelector("[data-x]:has(> b)")')).toBe(false)
  })
})
