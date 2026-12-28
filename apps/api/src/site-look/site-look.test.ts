import { describe, expect, it, vi } from "vitest"

import { readSite } from "./site-read.js"
import { sitePage } from "./site-look.js"

const base = "https://oak.example.com/"
const linked = '<link rel="stylesheet" href="/a.css">'
function look(html: string, ...styles: string[]) {
  const page = sitePage(html, new URL(base))
  return page.look(new Map(page.sheets.map((address, at) => [address, styles[at] ?? ""])))
}
const shade = (color: string) => `#${color}`
const mixed = ["color", "mix"].join("-")

const html = `<!doctype html><html class="font"><head>
<title>Oak | Tables that last</title>
<link rel="stylesheet" href="/a.css?v=1&amp;b=2"><link rel=preload as=style href=b.css onload="this.rel='stylesheet'">
<link rel="stylesheet" media="print" href="/print.css"><link rel="icon" href="/icon.png">
<meta property="og:site_name" content="Oak"><meta name="description" content="Tables, made once.">
<style>:root { --brand: rgb(20 90 60); --ink: ${shade("123")} }</style></head>
<body><header><a class="skip cta" href="#main">Skip to content</a><a class="cta" href="/buy">Start building</a></header>
<main id="main"><h1>Tables that <span aria-hidden="true">spin</span><span class="line">last a</span> life<b>time</b></h1>
<p class="lead">Made once.<br>Kept for good.</p><h2 class="gone">Not shown</h2>
<h2 aria-label="Our wood">O u r w o o d</h2><button class="quiet">Close</button></main>
<footer><p>Small print</p></footer></body></html>`
const sheet = `/* a { color: red } */
@layer base, tools;
@layer tools { h1 { color: var(--ink) } }
@layer base { h1 { color: red; font: 800 3rem/1.1 "Oak Display", serif } }
body { background: white; color: ${shade("333")}; font-family: system-ui, sans-serif }
.line { display: block } .gone { display: none }
.cta { background: var(--brand); color: var(--none, ${shade("fff")}); &:hover { background: black } }
header { .cta { font-weight: 600 } }
@media (max-width: 600px) { h1 { color: red } }
@media (prefers-color-scheme: dark) { body { background: black } }
main > p.lead:not(.gone) { color: oklch(calc(0.3 + 0.2) 0.1 150) }`

describe("a web page's own words and look", () => {
  it("are its lines as a reader sees them, in order, without what is hidden", () => {
    const { name, about, words } = look(html, sheet)
    expect({ name, about }).toEqual({ name: "Oak", about: "Tables, made once." })
    expect(words).toEqual([
      { part: "button", text: "Start building" },
      { part: "headline", text: "Tables that last a lifetime" },
      { part: "text", text: "Made once. Kept for good." },
      { part: "heading", text: "Our wood" },
    ])
  })

  it("are the typefaces and colours that win on a desktop screen", () => {
    const { fonts, colors } = look(html, sheet)
    expect(fonts).toEqual([
      { part: "button", family: "system-ui", weight: "600" },
      { part: "headline", family: "Oak Display", weight: "800" },
      { part: "text", family: "system-ui", weight: "400" },
      { part: "heading", family: "system-ui", weight: "700" },
    ])
    expect(colors).toEqual([
      { part: "page", color: shade("ffffff") },
      { part: "button", color: shade("145a3c") },
      { part: "button words", color: shade("ffffff") },
      { part: "headline", color: shade("112233") },
      { part: "text", color: shade("337344") },
      { part: "heading", color: shade("333333") },
    ])
  })

  it.each([
    [`.dark body { color: ${shade("fff")} }`, true],
    [`[data-theme="light"] { color: ${shade("000")} }`, true],
    [`@media (prefers-color-scheme:dark) { body { color: ${shade("fff")} } }`, true],
    [`.darkroom { color: ${shade("fff")} } .light\\:up { color: ${shade("000")} }`, false],
  ])("say when %s gives the site another look", (style, two) => {
    expect(look(`${linked}<h1>Oak</h1>`, style).twoLooks).toBe(two)
  })

  it("name the style sheets for the screen", () => {
    expect(sitePage(html, new URL(base)).sheets).toEqual([`${base}a.css?v=1&b=2`, `${base}b.css`])
  })

  it.each([
    ["the heavier selector", `#top { color: ${shade("111")} } h1 { color: ${shade("222")} }`, "111111"],
    ["the later of two equal ones", `h1 { color: ${shade("111")} } h1 { color: ${shade("222")} }`, "222222"],
    ["one marked important", `h1 { color: ${shade("111")} !important } #top { color: ${shade("222")} }`, "111111"],
    ["one outside a layer", `@layer a { #top { color: ${shade("222")} } } h1 { color: ${shade("111")} }`, "111111"],
    ["what the line itself says", `h1 { color: ${shade("222")} } h1 i { color: ${shade("111")} }`, "111111"],
    ["what stands above it", `main { color: ${shade("111")} } p { color: ${shade("222")} }`, "111111"],
    [
      "an attribute's part",
      `h1[class*="big"] { color: ${shade("111")} } h1[class^="big"] { color: ${shade("222")} }`,
      "111111",
    ],
    ["nothing it can't read", `h1 { color: ${mixed}(in srgb, red, blue) } body { color: ${shade("111")} }`, undefined],
  ])("take %s", (_, style, color) => {
    const page = `${linked}<main><h1 id="top" class="a big"><i>Oak</i></h1></main>`
    expect(look(page, style).colors.find(({ part }) => part === "headline")?.color).toBe(color && shade(color))
  })

  it.each([
    ["oklch(0.5 0.1 150)", "337344"],
    ["oklch(0.7 0.15 30)", "ed7665"],
    ["oklab(60% 0.1 -0.1)", "9f63ba"],
    ["lab(50 40 -30)", "a55bab"],
    ["lch(60% 40 200)", "00a3a7"],
    ["hsl(210 50% 40%)", "336699"],
    ["hsl(-30, 80%, 60%)", "eb4799"],
    ["rgb(10% 20% 30%)", "1a334d"],
  ])("give %s as a browser draws it", (written, drawn) => {
    const { colors } = look(`${linked}<h1>Oak</h1>`, `h1 { color: ${written} }`)
    expect(colors).toContainEqual({ part: "headline", color: shade(drawn) })
  })

  it.each([
    ["navy", "body { background: navy; color: white }", "000080"],
    ["the wrapper around the words", `main { background: ${shade("0a0a0a")}; color: white }`, "0a0a0a"],
    [
      "a colour from a variable",
      `:root { --bg: ${shade("101820")} } body { background: var(--bg); color: white }`,
      "101820",
    ],
    ["white when no sheet sets one", `h1 { color: ${shade("222")} }`, "ffffff"],
    [
      "and not the bar its name stands in",
      `body { background: ${shade("eee")} } header { background: black; color: white }`,
      "eeeeee",
    ],
    ["nothing under a picture", `body { background: ${shade("0b1020")} url(night.jpg); color: white }`, undefined],
    ["nothing under a gradient", "body { background: linear-gradient(black, navy); color: white }", undefined],
    ["nothing for a mix it can't read", `body { background: ${mixed}(in srgb, navy, red); color: white }`, undefined],
    ["nothing when the page asks for a dark look", ":root { color-scheme: dark }", undefined],
  ])("give the page %s", (_, style, color) => {
    const { colors } = look(`${linked}<main><header><h1>Oak</h1></header><p>Tables</p></main>`, style)
    expect(colors.find(({ part }) => part === "page")?.color).toBe(color && shade(color))
  })

  it("give no page colour when a style sheet did not arrive", () => {
    const { colors } = sitePage(`${linked}<h1>Oak</h1>`, new URL(base)).look(new Map())
    expect(colors).toEqual([])
  })

  it("give no page colour for a page that draws its words later", () => {
    expect(look(`<meta name="theme-color" content="${shade("111")}"><div id="root"></div>`).colors).toEqual([
      { part: "theme", color: shade("111111") },
    ])
  })

  it.each([
    ["(min-width: 900px)", true],
    ["not all and (min-width: 900px)", false],
    ["(not (max-width: 900px))", true],
    ["not screen", false],
    ["print", false],
    ["(width < 64rem)", false],
    ["(40rem <= width < 100rem)", true],
    ["(1500px > width >= 1450px)", false],
    ["(max-width: 40em), screen and (min-height: 10px)", true],
    ["(max-width: 10px) or (min-width: 10px)", true],
    ["(prefers-color-scheme: dark)", false],
    ["(width >= 1440px)", true],
    ["(width > 1440px)", false],
    ["(min-width: 640px)and (max-width: 767px)", false],
    ["screen and(min-width:0)", true],
    ["(hover: hover)", true],
    ["(max-device-width: 480px)", false],
    ["(-webkit-min-device-pixel-ratio: 2)", false],
    ["(min-width: 600pt)", true],
    ["(something: new)", false],
  ])("use a sheet meant for %s only when a desktop screen fits", (media, isUsed) => {
    const page = `<h1>Oak</h1><style media="${media}">h1 { color: ${shade("111")} }</style>`
    const inside = `<h1>Oak</h1><style>@media ${media} { h1 { color: ${shade("111")} } }</style>`
    const color = shade(isUsed ? "111111" : "000000")
    expect(look(page).colors).toContainEqual({ part: "headline", color })
    expect(look(inside).colors).toContainEqual({ part: "headline", color })
  })

  it("follow the page's own order, base address and choice of sheets", () => {
    const page = sitePage(
      `<base href="/kit/"><style>h1 { color: ${shade("222")} }</style><link rel=stylesheet href=a.css>
      <link rel="alternate stylesheet" href=other.css><link rel=stylesheet href=phone.css media="(max-width: 600px)">
      <h1>Oak</h1>`,
      new URL(base),
    )
    expect(page.sheets).toEqual([`${base}kit/a.css`])
    const styles = new Map([[`${base}kit/a.css`, '@import "deep/b.css" screen; @import url(p.css) print; h1 {}']])
    expect(page.imports(styles)).toEqual([`${base}kit/deep/b.css`])
    expect(page.look(styles).colors).toContainEqual({ part: "headline", color: shade("222222") })
    styles.set(`${base}kit/deep/b.css`, `h1 { color: ${shade("111")} }`)
    expect(page.imports(styles)).toEqual([])
    expect(page.look(styles).colors).toContainEqual({ part: "headline", color: shade("111111") })
  })

  it.each([
    ["<h1>Ship <span class=off>slower</span>faster</h1>", "Ship faster"],
    ["<h1>Ship<span class=reader>it is secret</span></h1>", "Ship"],
    ["<h1><span class=reader>Oak tables</span></h1>", "Oak tables"],
    ["<h1 class=row><span>Plan</span><span>Build</span></h1>", "Plan Build"],
    ["<h1 class=row><span>O</span><span>a</span><span>k</span></h1>", "Oak"],
    ["<h1>Set up<svg></svg>for free</h1>", "Set up for free"],
    ["<h1>H<sub>2</sub>O, <x-mark>not</x-mark> ice</h1>", "H2O, not ice"],
    ["<h1 class=loud>Oak tables</h1>", "OAK TABLES"],
    ["<h1 class=title>oak o'brien tables</h1>", "Oak O'brien Tables"],
    ["<h1>Ship<span class=away> it is secret</span></h1>", "Ship"],
    ["<div class=slant><h1>Oak tables</h1></div>", "Oak tables"],
  ])("read %s as it is drawn", (line, text) => {
    const style = `.off { display: none } .row { display: flex } .loud { text-transform: uppercase }
      .reader { position: absolute; clip: rect(0, 0, 0, 0) } .title { text-transform: capitalize }
      .away { position: absolute; left: -9999px }
      .slant { position: absolute; clip-path: polygon(0 0, 100% 0, 100% 90%, 0 100%) }`
    expect(look(`${linked}${line}`, style).words).toEqual([{ part: "headline", text }])
  })

  it("leave out folded answers and a whole hidden part", () => {
    const page = `${linked}<h1>Oak</h1><details><summary>Why?</summary><p>Folded</p></details><div class=off><h2>Off</h2></div>`
    expect(look(page, ".off { display: none }").words).toEqual([{ part: "headline", text: "Oak" }])
  })

  it.each([
    ["font: var(--big)", { family: "Oak Display", weight: "800" }],
    ["font: bold x-large Oak Large", { family: "Oak Large", weight: "bold" }],
    ["font-weight: revert", { family: "Oak Text", weight: "700" }],
    ["font: inherit", { family: "Oak Text", weight: "300" }],
    [`font-family: ${"x".repeat(80)}`, undefined],
  ])("take a typeface from %s", (style, font) => {
    const css = `:root { --big: 800 3rem/1 "Oak Display" } body { font: 300 1rem Oak Text } h1 { ${style} }`
    expect(look(`${linked}<h1>Oak</h1>`, css).fonts).toEqual(font === undefined ? [] : [{ part: "headline", ...font }])
  })

  it("keep the order of a rule and the rules inside it", () => {
    const { colors } = look(
      `${linked}<h1>Oak</h1>`,
      `h1 { color: ${shade("111")}; & { color: ${shade("222")} } color: ${shade("333")} }`,
    )
    expect(colors).toContainEqual({ part: "headline", color: shade("333333") })
  })
})

describe("reading a page apart", () => {
  const never = new AbortController().signal

  it("asks for its style sheets by address, then for the ones they bring in", async () => {
    const asked: string[] = []
    const styles: Readonly<Record<string, string>> = {
      [`${base}a.css?v=1&b=2`]: `@import "c.css";${sheet}`,
      [`${base}c.css`]: "h2 { font-weight: 100 }",
    }
    const styleOf = async (address: string) => {
      asked.push(address)
      return styles[address] ?? ""
    }
    const site = await readSite({ html, base }, styleOf, never)
    expect(asked).toEqual([`${base}a.css?v=1&b=2`, `${base}b.css`, `${base}c.css`])
    expect(site?.colors).toEqual(look(html, sheet).colors)
    expect(site?.fonts).toContainEqual({ part: "heading", family: "system-ui", weight: "100" })
  })

  it("gives nothing when a page takes too long or is no longer wanted", async () => {
    expect(await readSite({ html, base }, async () => "", never, 1)).toBeUndefined()
    expect(await readSite({ html, base }, async () => "", AbortSignal.abort())).toBeUndefined()
  })

  it("asks for sixty sheets at most, and for no endless address", async () => {
    const links = Array.from({ length: 80 }, (_, at) => `<link rel=stylesheet href=${at}.css>`).join("")
    const asked: string[] = []
    const styleOf = async (address: string) => (asked.push(address), "")
    const page = `<link rel=stylesheet href=/${"a".repeat(3_000)}.css>${links}<h1>Oak</h1>`
    expect(await readSite({ html: page, base }, styleOf, never)).toBeDefined()
    expect(asked).toHaveLength(60)
    expect(asked[0]).toBe(`${base}0.css`)
  })

  it("gives nothing when a style sheet can't be asked for", async () => {
    const page = { html: `${linked}<h1>Oak</h1>`, base }
    expect(await readSite(page, () => Promise.reject(new Error("no")), never)).toBeUndefined()
  })

  it("gives nothing for a page that fills its memory", async () => {
    const huge = "<i>a</i>".repeat(1_500_000)
    expect(await readSite({ html: huge, base }, async () => "", never, 5_500)).toBeUndefined()
  }, 20_000)

  it("takes two at once, turns a third away, and is free again after them", async () => {
    const open: (() => void)[] = []
    const held = () => new Promise<string>((give) => open.push(() => give("")))
    const page = { html: `${linked}<h1>Oak</h1>`, base }
    const two = [readSite(page, held, never), readSite(page, held, never)]
    expect(await readSite(page, held, never)).toBeUndefined()
    await vi.waitFor(() => expect(open).toHaveLength(2), 5_000)
    for (const give of open) give()
    for (const site of await Promise.all(two)) expect(site?.words).toEqual([{ part: "headline", text: "Oak" }])
    expect(await readSite(page, async () => "", never)).toBeDefined()
  }, 20_000)
})
