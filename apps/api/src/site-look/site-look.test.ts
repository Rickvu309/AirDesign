import { describe, expect, it } from "vitest"

import { readSite } from "./site-read.js"
import { sitePage } from "./site-look.js"

const base = "https://oak.example.com/"
const look = (html: string, ...styles: string[]) => sitePage(html, new URL(base)).look(styles)
const shade = (color: string) => `#${color}`

const html = `<!doctype html><html class="font"><head>
<title>Oak | Tables that last</title>
<link rel="stylesheet" href="/a.css?v=1&amp;b=2"><link rel=preload as=style href=b.css>
<link rel="stylesheet" media="print" href="/print.css"><link rel="icon" href="/icon.png">
<meta property="og:site_name" content="Oak"><meta name="description" content="Tables, made once.">
<style>:root { --brand: rgb(20 90 60); --ink: #123 }</style></head>
<body><header><a class="skip cta" href="#main">Skip to content</a><a class="cta" href="/buy">Start building</a></header>
<main id="main"><h1>Tables that <span aria-hidden="true">spin</span><span class="line">last a</span> life<b>time</b></h1>
<p class="lead">Made once.<br>Kept for good.</p><h2 class="gone">Not shown</h2>
<h2 aria-label="Our wood">O u r w o o d</h2><button class="quiet">Close</button></main>
<footer><p>Small print</p></footer></body></html>`
const sheet = `/* a { color: red } */
@layer base, tools;
@layer tools { h1 { color: var(--ink) } }
@layer base { h1 { color: red; font: 800 3rem/1.1 "Oak Display", serif } }
body { background: white; color: #333; font-family: system-ui, sans-serif }
.line { display: block } .gone { display: none }
.cta { background: var(--brand); color: var(--none, #fff); &:hover { background: black } }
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
      { part: "button words", color: shade("ffffff") },
      { part: "button", color: shade("145a3c") },
      { part: "headline", color: shade("112233") },
      { part: "text", color: shade("337344") },
      { part: "heading", color: shade("333333") },
    ])
  })

  it.each([
    [".dark body { color: #fff }", true],
    ['[data-theme="light"] { color: #000 }', true],
    ["@media (prefers-color-scheme:dark) { body { color: #fff } }", true],
    [".darkroom { color: #fff } .light\\:up { color: #000 }", false],
  ])("say when %s gives the site another look", (style, two) => {
    expect(look("<body><h1>Oak</h1>", style).twoLooks).toBe(two)
  })

  it("name the style sheets for the screen", () => {
    expect(sitePage(html, new URL(base)).sheets).toEqual([`${base}a.css?v=1&b=2`, `${base}b.css`])
  })

  it.each([
    ["the heavier selector", "#top { color: #111 } h1 { color: #222 }", "111111"],
    ["the later of two equal ones", "h1 { color: #111 } h1 { color: #222 }", "222222"],
    ["one marked important", "h1 { color: #111 !important } #top { color: #222 }", "111111"],
    ["one outside a layer", "@layer a { #top { color: #222 } } h1 { color: #111 }", "111111"],
    ["what the line itself says", "h1 { color: #222 } h1 i { color: #111 }", "111111"],
    ["what stands above it", "main { color: #111 } p { color: #222 }", "111111"],
    ["an attribute's part", 'h1[class*="big"] { color: #111 } h1[class^="big"] { color: #222 }', "111111"],
    ["nothing it can't read", "h1 { color: color-mix(in srgb, red, blue) } body { color: #111 }", undefined],
  ])("take %s", (_, style, color) => {
    const page = '<body><main><h1 id="top" class="a big"><i>Oak</i></h1></main>'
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
    const { colors } = look("<body><h1>Oak</h1>", `h1 { color: ${written} }`)
    expect(colors).toContainEqual({ part: "headline", color: shade(drawn) })
  })

  it("come from a page read apart, with its style sheets asked for by address", async () => {
    const asked: string[] = []
    const over = new AbortController().signal
    const site = await readSite({ html, base }, async (at) => (asked.push(at) === 1 ? sheet : ""), over)
    expect(asked).toEqual([`${base}a.css?v=1&b=2`, `${base}b.css`])
    expect(site).toEqual(look(html, sheet))
  })

  it("are left out when a page takes too long to read", async () => {
    const over = new AbortController().signal
    expect(await readSite({ html, base }, async () => "", over, 1)).toBeUndefined()
    expect(await readSite({ html, base }, async () => "", AbortSignal.abort())).toBeUndefined()
  })
})
