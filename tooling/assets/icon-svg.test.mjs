import assert from "node:assert/strict"
import { test } from "node:test"
import { compiledIcon, iconProblems } from "./icon-svg.mjs"

const svg = (body, open = 'viewBox="0 0 64 64"') => `<svg xmlns="http://www.w3.org/2000/svg" ${open}>${body}</svg>`

const refusal = (source) => {
  try {
    compiledIcon(source)
  } catch (error) {
    return error.message
  }
  return undefined
}

test("refuses active and external content instead of cleaning it", () => {
  for (const [body, word] of [
    ['<script>alert(1)</script><path d="M0 0h1v1z"/>', "script"],
    ['<foreignObject width="1" height="1"><div/></foreignObject>', "foreignObject"],
    ['<image href="https://example.com/a.png" width="1" height="1"/>', "image"],
    ['<path d="M0 0h1v1z"><animate attributeName="opacity" to="0"/></path>', "animate"],
    ['<path d="M0 0h1v1z"><set attributeName="fill" to="red"/></path>', "set"],
    ['<path d="M0 0h1v1z" onclick="alert(1)"/>', "onclick"],
    ['<use href="https://example.com/sprite.svg#a"/>', "href"],
    ['<use xlink:href="other.svg#a" xmlns:xlink="http://www.w3.org/1999/xlink"/>', "href"],
    ['<path d="M0 0h1v1z" fill="url(https://example.com/a.svg#g)"/>', "url"],
    ['<path d="M0 0h1v1z" style="fill:url(https://example.com/a.svg#g)"/>', "url"],
    ['<path d="M0 0h1v1z" fill="URL(https://example.com/a.svg#g)"/>', "url"],
    ['<path d="M0 0h1v1z" fill="\\75rl(https://example.com/a.svg#g)"/>', "escape"],
    ['<style>.a{fill:\\75rl(https://example.com/a.svg#g)}</style><path class="a" d="M0 0h1v1z"/>', "escape"],
    ['<style>@import url("https://example.com/a.css");</style><path d="M0 0h1v1z"/>', "style"],
    ['<a href="https://example.com"><path d="M0 0h1v1z"/></a>', "link"],
    ['<a href="#p"><path id="p" d="M0 0h1v1z"/></a>', "link"],
    [
      '<defs><filter id="f"><feFlood flood-color="white"/></filter></defs><path d="M0 0h1v1z" filter="url(#f)"/>',
      "filter",
    ],
    ['<text x="1" y="1">api</text>', "text"],
    ['<path d="M0 0h1v1z" fill="url(#missing)"/>', "missing"],
  ])
    assert.match(refusal(svg(body)) ?? "nothing refused", new RegExp(word), body)
})

test("refuses entity declarations", () => {
  const source = `<!DOCTYPE svg [<!ENTITY big "x">]><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><path d="M0 0h1v1z" fill="&big;"/></svg>`
  assert.match(refusal(source) ?? "nothing refused", /entit/)
})

test("drops what an editor leaves behind and keeps the drawing", () => {
  const { nodes } = compiledIcon(
    svg(
      '<title>Lambda</title><desc>made</desc><metadata><x/></metadata><sodipodi:namedview xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"/><g id="layer1" class="cls" data-name="Layer 1"><path id="p" d="M1 1h10v10H1z" fill="tan"/></g>',
    ),
  )
  assert.equal(JSON.stringify(nodes).includes("title"), false)
  assert.equal(JSON.stringify(nodes).includes("Layer 1"), false)
  assert.equal(JSON.stringify(nodes).includes('"id"'), false)
  assert.equal(JSON.stringify(nodes).toLowerCase().includes("tan"), true)
})

test("renames internal ids per icon and rewrites every reference to match", () => {
  const { nodes } = compiledIcon(
    svg(
      '<defs><linearGradient id="vendor-long-gradient-name" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="navy"/><stop offset="1" stop-color="teal"/></linearGradient><clipPath id="clip0_123"><rect width="30" height="30"/></clipPath></defs><g clip-path="url(#clip0_123)"><path d="M0 0h40v40H0z" fill="url(#vendor-long-gradient-name)"/><circle cx="50" cy="50" r="5" fill="url(#vendor-long-gradient-name)"/></g>',
    ),
  )
  const text = JSON.stringify(nodes)
  assert.equal(text.includes("vendor-long-gradient-name"), false)
  assert.equal(text.includes("clip0_123"), false)
  assert.deepEqual(iconProblems({ viewBox: "0 0 64 64", nodes }), [])
  const ids = [...text.matchAll(/"id":"([^"]+)"/g)].map((match) => match[1])
  assert.deepEqual([...ids].sort(), ["a", "b"])
  assert.match(text, /"clipPath":"url\(#[ab]\)"/)
  assert.match(text, /"stopColor"/)
})

test("inlines class colours from a style sheet into attributes", () => {
  const { nodes } = compiledIcon(
    svg(
      '<defs><style>.cls-1{fill:tan;}.cls-2{fill:red;}</style></defs><path class="cls-1" d="M0 0h10v10H0z"/><path class="cls-2" d="M20 0h10v10H20z"/><path class="cls-1" d="M40 0h10v10H40z"/>',
    ),
  )
  const text = JSON.stringify(nodes)
  assert.equal(text.includes("style"), false)
  assert.equal(text.includes("class"), false)
  assert.match(text, /"tan"/)
  assert.match(text, /"red"/)
})

test("moves a viewBox to start at 0 0 and rounds it", () => {
  const icon = compiledIcon(svg('<path d="M10 20h5v5h-5z"/>', 'viewBox="10 20 18.035334 17.500378"'))
  assert.equal(icon.viewBox, "0 0 18.04 17.5")
  assert.deepEqual(iconProblems(icon), [])
  const sized = compiledIcon(svg('<path d="M0 0h5v5H0z"/>', 'width="48" height="48"'))
  assert.equal(sized.viewBox, "0 0 48 48")
})

test("keeps a root fill the drawing relies on", () => {
  const { nodes } = compiledIcon(svg('<path d="M0 0h5v5H0z"/>', 'viewBox="0 0 8 8" fill="none" stroke="black"'))
  assert.match(JSON.stringify(nodes), /"fill":"none"/)
})

test("draws a link with no address as a group, and drops a filter nothing uses", () => {
  const { nodes } = compiledIcon(
    svg('<defs><filter id="f"><feFlood flood-color="white"/></filter></defs><a id="a1"><path d="M0 0h1v1z"/></a>'),
  )
  assert.equal(JSON.stringify(nodes).includes("filter"), false)
  assert.equal(JSON.stringify(nodes).includes('["a"'), false)
  assert.match(JSON.stringify(nodes), /"path"/)
})

test("gives the same bytes for the same input", () => {
  const source = svg(
    '<defs><linearGradient id="g"><stop offset="0" stop-color="red"/></linearGradient></defs><path d="M0.123456 0h10.987654v10H0z" fill="url(#g)"/>',
  )
  assert.equal(JSON.stringify(compiledIcon(source)), JSON.stringify(compiledIcon(source)))
})

test("names every problem in a compiled icon it is handed", () => {
  assert.deepEqual(
    iconProblems({
      viewBox: "1 0 10 10",
      nodes: [
        ["script", {}],
        ["path", { d: "M0 0", onClick: "x", fill: "url(#nowhere)" }],
        ["use", { href: "https://example.com/a.svg#b" }],
        ["g", { id: "a" }, [["g", { id: "a" }]]],
        ["path", { d: "M0 0", fill: "URL(https://example.com/a.svg#g)" }],
        ["path", { d: "M0 0", fill: "\\75rl(https://example.com/a.svg#g)" }],
      ],
    }),
    [
      "viewBox 1 0 10 10 does not start at 0 0",
      "element script is not allowed",
      "attribute onClick on path is not allowed",
      "href https://example.com/a.svg#b on use is not a reference inside this icon",
      "id a is used twice",
      "url(https://example.com/a.svg#g) on path points outside the icon",
      "fill on path holds an escape",
      "url(#nowhere) names no element in this icon",
    ],
  )
})
