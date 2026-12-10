import { describe, expect, it } from "vitest"
import { limits } from "../model/index.js"
import { cleanSvg, svgToInk } from "./svg-clean.js"
import { utf8Bytes, utf8Text } from "../model/index.js"

const bytes = utf8Bytes
const open = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 10 10">'
const head = open

function cleaned(text: string): string {
  const result = cleanSvg(bytes(text))
  if (!result.ok) throw new Error(`refused: ${result.refusal}`)
  return utf8Text(result.bytes) ?? ""
}

const refusal = (text: string) => {
  const result = cleanSvg(bytes(text))
  return result.ok ? null : result.refusal
}

describe("an SVG is rebuilt from what AirDesign allows, never passed through", () => {
  it("keeps shapes, paint, gradients and fragment references", () => {
    const text = `${open}<defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="black"/></linearGradient><radialGradient id="h" xlink:href="#g" xmlns:xlink="http://www.w3.org/1999/xlink"/></defs><g transform="translate(1 1)"><path d="M0 0h5v5z" fill="url(#g)" fill-rule="evenodd"/><use href="#g"/><rect width="2" height="2" style="fill:url('#h');opacity:.5"/></g></svg>`
    expect(cleaned(text)).toBe(
      `${head}<defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="black"/></linearGradient><radialGradient id="h" href="#g"/></defs><g transform="translate(1 1)"><path d="M0 0h5v5z" fill="url(#g)" fill-rule="evenodd"/><use href="#g"/><rect width="2" height="2" style="fill:url('#h');opacity:.5"/></g></svg>`,
    )
  })

  it("removes scripts, foreign content, embedded documents and animation with everything inside them", () => {
    const text = `${open}<script>alert(1)</script><foreignObject><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject><iframe src="x"/><object data="x"/><embed src="x"/><rect width="1" height="1"><animate attributeName="fill" to="red"/><set attributeName="href" to="javascript:alert(1)"/><animateTransform attributeName="transform"/><animateMotion path="M0 0"/></rect><title>Mark</title><metadata>x</metadata></svg>`
    expect(cleaned(text)).toBe(`${head}<rect width="1" height="1"/></svg>`)
  })

  it("removes every event handler, script address and outside reference, and keeps the fragment ones", () => {
    const text = `${open.replace(">", ' onload="alert(1)">')}<rect width="1" height="1" onclick="x" ONMOUSEOVER="y" fill="url(https://evil.example/p#a)" filter="url(#ok)" style="background:url(//evil.example/x)"/><use href=" java&#x09;script:alert(1)"/><use href="https://evil.example/s.svg#m"/><use href="#m"/><image href="${pngHeader(1, 1)}" width="1" height="1"/><image href="data:image/svg+xml;base64,PHN2Zz4=" width="1" height="1"/><image href="https://evil.example/t.png" width="1" height="1"/></svg>`
    expect(cleaned(text)).toBe(
      `${head}<rect width="1" height="1" filter="url(#ok)"/><use/><use/><use href="#m"/><image href="${pngHeader(1, 1)}" width="1" height="1"/><image width="1" height="1"/><image width="1" height="1"/></svg>`,
    )
  })

  it("drops editor metadata from other namespaces and attributes it does not know", () => {
    const text = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="10" height="10" viewBox="0 0 10 10" version="1.1" id="svg1" inkscape:version="1.3"><sodipodi:namedview id="n"/><rect width="1" height="1" data-name="Layer 1" inkscape:label="box"/></svg>`
    expect(cleaned(text)).toBe(`${head.replace(">", ' id="svg1">')}<rect width="1" height="1"/></svg>`)
  })

  it("keeps a stylesheet that stays inside the file, rewritten as plain text", () => {
    const text = `${open}<style><![CDATA[.a{fill:red}.a>b{fill:url(#g)}]]></style><rect class="a" width="1" height="1"/></svg>`
    expect(cleaned(text)).toBe(
      `${head}<style>.a{fill:red}.a&gt;b{fill:url(#g)}</style><rect class="a" width="1" height="1"/></svg>`,
    )
  })

  it.each([
    ["an import", "@import url(https://evil.example/x.css);"],
    ["a font from elsewhere", "@font-face{src:url(https://evil.example/f.woff)}"],
    ["an outside picture", ".a{fill:url(https://evil.example/p.svg#a)}"],
    ["an escape that could hide either", ".a{fill:\\75rl(x)}"],
  ])("refuses a stylesheet holding %s", (_name, css) => {
    expect(refusal(`${open}<style>${css}</style></svg>`)).toBe("type")
  })

  it("drops a document type that declares nothing, and refuses one that declares entities", () => {
    expect(
      cleaned(
        `<?xml version="1.0"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">${open}<rect width="1" height="1"/></svg>`,
      ),
    ).toBe(`${head}<rect width="1" height="1"/></svg>`)
    expect(refusal(`<!DOCTYPE svg [<!ENTITY a "b">]>${open}<text>&a;</text></svg>`)).toBe("type")
    expect(refusal(`${open}<text>&a;</text></svg>`)).toBe("type")
    expect(cleaned(`${open}<text x="1">&lt;A&amp;B&#33;&#x3E;</text></svg>`)).toBe(
      `${head}<text x="1">&lt;A&amp;B!&gt;</text></svg>`,
    )
  })

  it.each([
    ["an unclosed element", `${open}<g><rect/></svg>`],
    ["a stray closing tag", `${open}</g></svg>`],
    ["text after the root", `${open}</svg>trailing`],
    ["an unquoted attribute", `${open}<rect width=1/></svg>`],
    ["a repeated attribute", `${open}<rect width="1" width="2"/></svg>`],
    ["a processing instruction inside", `${open}<?php echo 1 ?></svg>`],
    ["a root that is not an SVG", `<html xmlns="http://www.w3.org/1999/xhtml"><svg/></html>`],
    ["an SVG in another namespace", `<svg xmlns="http://evil.example/ns" width="1" height="1"/>`],
    ["bytes that are not UTF-8", "ÿ"],
  ])("refuses %s rather than guess at it", (_name, text) => {
    const raw = text === "ÿ" ? new Uint8Array([0x3c, 0x73, 0x76, 0x67, 0xff, 0x3e]) : bytes(text)
    const result = cleanSvg(raw)
    expect(result.ok ? null : result.refusal).toBe("type")
  })

  it("refuses a file over its byte limit or with more elements than a logo needs", () => {
    const long = `${open}<path d="M0 0${"h1".repeat(limits.svgBytes / 2)}"/></svg>`
    expect(refusal(long)).toBe("size")
    const many = `${open}${"<rect/>".repeat(limits.svgElements)}</svg>`
    expect(refusal(many)).toBe("size")
    const deep = `${open}${"<g>".repeat(300)}${"</g>".repeat(300)}</svg>`
    expect(refusal(deep)).toBe("size")
  })

  it("writes the root's size in pixels with the viewBox's own shape", () => {
    expect(cleaned('<svg xmlns="http://www.w3.org/2000/svg" width="75pt" height="30pt" viewBox="0 0 100 40"/>')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="40" viewBox="0 0 100 40"/>',
    )
    expect(cleaned('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"/>')).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"/>',
    )
    expect(
      cleaned(
        '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50" viewBox="0 0 100 100" preserveAspectRatio="xMinYMin slice"/>',
      ),
    ).toBe('<svg xmlns="http://www.w3.org/2000/svg" width="50" height="50" viewBox="0 0 100 100"/>')
    expect(refusal('<svg xmlns="http://www.w3.org/2000/svg" width="50%"/>')).toBe("type")
  })

  it("gives the same bytes when cleaned twice", () => {
    const once = cleanSvg(bytes(`${open}<rect width="1" height="1" onclick="x"/></svg>`))
    if (!once.ok) throw new Error("refused")
    const twice = cleanSvg(once.bytes)
    expect(twice.ok && utf8Text(twice.bytes)).toBe(utf8Text(once.bytes))
  })
})

function pngHeader(width: number, height: number): string {
  const header = new Uint8Array(33)
  header.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
  new DataView(header.buffer).setUint32(16, width)
  new DataView(header.buffer).setUint32(20, height)
  header[24] = 8
  header[25] = 6
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
  let text = ""
  for (let at = 0; at < header.length; at += 3) {
    const word = (header[at]! << 16) | ((header[at + 1] ?? 0) << 8) | (header[at + 2] ?? 0)
    text += [18, 12, 6, 0].map((shift) => letters[(word >> shift) & 63]).join("")
  }
  return `data:image/png;base64,${text}`
}

const embedded = (...sizes: readonly (readonly [number, number])[]) =>
  `${open}${sizes.map(([w, h]) => `<image width="10" height="10" href="${pngHeader(w, h)}"/>`).join("")}</svg>`

function fanOut(levels: number, each: number): string {
  const groups = Array.from(
    { length: levels },
    (_, level) => `<g id="a${String(level + 1)}">${`<use href="#a${String(level)}"/>`.repeat(each)}</g>`,
  )
  return `${open}<defs><g id="a0"><rect width="1" height="1"/></g>${groups.join("")}</defs><use href="#a${String(levels)}"/></svg>`
}

describe("an SVG draws no more than its limits once its references are followed", () => {
  it("refuses a small file whose nested uses stand for a billion shapes, and one past the drawn limit", () => {
    expect(fanOut(9, 10).length).toBeLessThan(2_000)
    expect(refusal(fanOut(9, 10))).toBe("size")
    expect(refusal(fanOut(5, 10))).toBe("size")
  })

  it("keeps a single use, a mark reused many times and a sprite of symbols", () => {
    expect(cleaned(`${open}<defs><g id="g"><rect width="1" height="1"/></g></defs><use href="#g"/></svg>`)).toContain(
      '<use href="#g"/>',
    )
    expect(refusal(fanOut(3, 10))).toBeNull()
    const sprite = `${open}<defs>${Array.from({ length: 40 }, (_, at) => `<symbol id="s${String(at)}"><path d="M0 0h1v1z"/><circle r="1"/></symbol>`).join("")}</defs>${Array.from({ length: 400 }, (_, at) => `<use href="#s${String(at % 40)}"/>`).join("")}</svg>`
    expect(refusal(sprite)).toBeNull()
  })

  it("refuses a reference that loops back into itself or chains deeper than any drawing needs", () => {
    expect(refusal(`${open}<g id="a"><use href="#a"/></g></svg>`)).toBe("size")
    expect(refusal(`${open}<pattern id="p"><rect width="1" height="1" fill="url(#p)"/></pattern></svg>`)).toBe("size")
    const chain = Array.from({ length: 40 }, (_, at) => `<g id="c${String(at)}"><use href="#c${String(at + 1)}"/></g>`)
    expect(refusal(`${open}<defs>${chain.join("")}<g id="c40"/></defs><use href="#c0"/></svg>`)).toBe("size")
  })

  it("counts a marker once for each point of the line that carries it, and a stylesheet's reference for every element", () => {
    const marker = `<marker id="m">${"<rect/>".repeat(50)}</marker>`
    expect(
      refusal(`${open}<defs>${marker}</defs><path d="M0 0${" l1 1".repeat(600)}" marker-mid="url(#m)"/></svg>`),
    ).toBe("size")
    expect(refusal(`${open}<defs>${marker}</defs><path d="M0 0L5 5" marker-end="url(#m)"/></svg>`)).toBeNull()
    const clip = `<clipPath id="c">${"<rect/>".repeat(50)}</clipPath>`
    expect(
      refusal(
        `${open}<style>.a{clip-path:url(#c)}</style><defs>${clip}</defs>${'<rect class="a"/>'.repeat(1_000)}</svg>`,
      ),
    ).toBe("size")
    expect(
      refusal(
        `${open}<style>.a{clip-path:url(#c)}</style><defs><clipPath id="c"><rect/></clipPath></defs>${'<rect class="a"/>'.repeat(1_000)}</svg>`,
      ),
    ).toBeNull()
  })

  it("follows a reference written in capitals and one a stylesheet gives to elements inside a mask", () => {
    const capitals = Array.from(
      { length: 9 },
      (_, level) =>
        `<mask id="a${String(level + 1)}">${`<rect width="1" height="1" mask="URL(#a${String(level)})"/>`.repeat(10)}</mask>`,
    )
    expect(
      refusal(
        `${open}<defs><mask id="a0"><rect width="1" height="1"/></mask>${capitals.join("")}</defs><rect width="1" height="1" mask="URL(#a9)"/></svg>`,
      ),
    ).toBe("size")
    const rules = Array.from({ length: 10 }, (_, level) => `.l${String(level + 1)}{mask:url(#a${String(level)})}`)
    const masks = Array.from(
      { length: 9 },
      (_, level) =>
        `<mask id="a${String(level + 1)}">${`<rect width="1" height="1" class="l${String(level + 1)}"/>`.repeat(10)}</mask>`,
    )
    const chained = `${open}<style>${rules.join("")}</style><defs><mask id="a0"><rect width="1" height="1"/></mask>${masks.join("")}</defs><rect width="1" height="1" class="l10"/></svg>`
    expect(chained.length).toBeLessThan(5_000)
    expect(refusal(chained)).toBe("size")
  })
})

describe("an SVG's embedded pictures stay under the pixel limit", () => {
  it("keeps a small embedded picture, as a logo with a raster badge has", () => {
    expect(cleaned(embedded([256, 256]))).toContain(pngHeader(256, 256))
  })

  it("refuses an embedded picture over the pixel limit, and several that add up past it", () => {
    expect(refusal(embedded([30_000, 30_000]))).toBe("size")
    expect(refusal(embedded([5_000, 5_000], [5_000, 5_000]))).toBe("size")
  })

  it("drops an embedded picture whose size cannot be read", () => {
    expect(cleaned(`${open}<image width="1" height="1" href="data:image/png;base64,AAAA"/></svg>`)).toBe(
      `${head}<image width="1" height="1"/></svg>`,
    )
  })
})

describe("an SVG cut to its ink stays vector", () => {
  it("moves the viewBox to the ink measured on a drawing of any scale, and sizes the root to match", () => {
    const text = cleaned(
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 200 200"><path d="M60 60h80v80H60z"/></svg>',
    )
    const cut = svgToInk(bytes(text), { x: 75, y: 75, w: 100, h: 100 }, { width: 250, height: 250 })
    expect(utf8Text(cut)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="60 60 80 80"><path d="M60 60h80v80H60z"/></svg>',
    )
  })
})
