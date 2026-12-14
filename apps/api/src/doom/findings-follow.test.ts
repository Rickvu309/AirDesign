import { loadFontLayout } from "@airdesign/fonts"
import { beforeAll, describe, expect, it } from "vitest"

import {
  corpus,
  corpusDeck,
  findingKinds,
  type Heard,
  prelude,
  type Reader,
  type Said,
} from "./testing/findings-corpus.js"

const id = /\b([a-z0-9]+:\d+)\b/
const ids = (words: string) => [...words.matchAll(new RegExp(id, "g"))].map(([, each]) => each!)
const box = /\{ x: (-?\d+), y: (-?\d+), w: (\d+), h: (\d+) \}/
const boxAt = (words: string) => {
  const [, x, y, w, h] = words.match(box)!.map(Number)
  return { x: x!, y: y!, w: w!, h: h! }
}
const signed = (way: string, px: string) => (way === "down" ? 1 : -1) * Number(px)

const tools = `const bodyOf = (s) => {
  const v = variables({})
  const kids = get({ target: s }).nodes.filter((n) => n.parent === s)
  const title = kids.find((n) => n.textStyle === "title")
  const foot = kids.filter((n) => n.kind === "text" && n.box.y >= v["layout.region.source.y"] - 40)
  return kids.filter((n) => n !== title && !foot.includes(n))
}
const shift = (layers, by) => { for (const n of layers) update({ target: n.id, box: { y: n.box.y + by } }) }
const nodeOf = (target) => get({ target }).nodes.find((n) => n.id === target)
const redraw = (s, to, from) => {
  const body = bodyOf(s)
  const x = Math.min(...body.map((n) => n.box.x))
  const y = Math.min(...body.map((n) => n.box.y))
  const at = from ?? { x, y, w: Math.max(...body.map((n) => n.box.x + n.box.w)) - x, h: Math.max(...body.map((n) => n.box.y + n.box.h)) - y }
  const sx = to.w / at.w
  const sy = to.h / at.h
  for (const n of body)
    update({ target: n.id, box: { x: Math.round(to.x + (n.box.x - at.x) * sx), y: Math.round(to.y + (n.box.y - at.y) * sy), w: Math.round(n.box.w * sx), ...(n.kind === "text" ? {} : { h: Math.round(n.box.h * sy) }) } })
}
`

const balloonMove = (node: string, note: string) => {
  const to = note.match(/to x (-?\d{1,5}), y (-?\d{1,5})(?: with tail \[(-?\d{1,5}), (-?\d{1,5})\])?/)
  if (to === null) return undefined
  const tail = to[3] === undefined ? "" : `\nupdate({ target: "${node}", props: { tail: [${to[3]}, ${to[4]!}] } })`
  return `update({ target: "${node}", box: { x: ${to[1]!}, y: ${to[2]!} } })${tail}`
}

const slideOf = (note: string) => note.match(/slide \d+ \(([a-z0-9]+:\d+)\)/)![1]!

type Figure = {
  parts: { name: string; on?: string; at?: number[]; length?: number; move?: string }[]
  camera?: unknown
  studio?: Record<string, unknown>
}

const figureOf = (script: string): Figure =>
  JSON.parse(
    (script.match(/block\(s, "figure", (\{.*\}), \{ w: [^}]*\}\)/) ??
      script.match(/block\(s, "figure", (\{.*\})\)/))![1]!,
  ) as Figure

const figureMove = (said: Said, script: string) => {
  const found = said.note.match(/Move "(.+?)" (?:along ([+-])([xyz])|(up|down)) by ([\d.]+)/)
  if (found === null) return undefined
  const [, name, sign, axis, way, by] = found
  const at = axis === undefined ? 2 : "xyz".indexOf(axis)
  const step = (sign === "-" || way === "down" ? -1 : 1) * Number(by)
  const figure = figureOf(script)
  const carried = new Set([name, ...[...said.note.matchAll(/the detail "(.+?)"/g)].map(([, each]) => each)])
  for (const part of figure.parts)
    if (carried.has(part.name) && part.at !== undefined) part.at[at] = Number((part.at[at]! + step).toFixed(3))
  return `update({ target: "${said.node!}", props: { parts: ${JSON.stringify(figure.parts)} } })`
}

type Follow = (said: Said, script: string) => string | undefined

const follow: Record<string, Follow | string> = {
  "empty-band": ({ note }) => {
    const s = slideOf(note)
    const fix = note.slice(note.indexOf("a quarter of the slide;"))
    const resized = [...fix.matchAll(/the box of (.+?) to (\{ x: -?\d+, y: -?\d+, w: \d+, h: \d+ \})/g)]
    if (resized.length > 0)
      return resized
        .map(([, named, to]) => `update({ target: "${ids(named!).at(-1)!}", box: ${JSON.stringify(boxAt(to!))} })`)
        .join("\n")
    if (fix.includes("draw them again across"))
      return `redraw("${s}", ${JSON.stringify(boxAt(fix.slice(fix.indexOf("again across"))))}, ${JSON.stringify(boxAt(fix))})`
    const moved = fix.match(/; move (.+) (down|up) (\d+) px, so they start/)
    if (moved === null) return undefined
    const by = signed(moved[2]!, moved[3]!)
    const named = ids(moved[1]!)
    return named.length > 0
      ? `shift(${JSON.stringify(named)}.map(nodeOf), ${String(by)})`
      : `shift(bodyOf("${s}"), ${String(by)})`
  },
  "body-gap": ({ note }) => {
    if (note.includes("draw it again across"))
      return `redraw("${slideOf(note)}", ${JSON.stringify(boxAt(note.slice(note.indexOf("again across"))))})`
    const [, way, px] = note.match(/move the body (down|up) (\d+) px/)!
    return `shift(bodyOf("${slideOf(note)}"), ${String(signed(way!, px!))})`
  },
  "title-number": ({ note }) => {
    const insert = note.slice(note.indexOf("insert({")).replace(/\.$/, "")
    const fit = note.match(/fit its layers from (\{.+?\}) into (\{.+?\}) with/)
    if (fit !== null)
      return `redraw("${slideOf(note)}", ${JSON.stringify(boxAt(fit[2]!))}, ${JSON.stringify(boxAt(fit[1]!))})\n${insert}`
    const set = note.match(/set the box of (.+?) to (\{ x: -?\d+, y: -?\d+, w: \d+, h: \d+ \})(, fit the)?/)
    if (set === null) return insert
    return set[3] === undefined
      ? `update({ target: "${ids(set[1]!).at(-1)!}", box: ${JSON.stringify(boxAt(set[2]!))} })\n${insert}`
      : undefined
  },
  "sound-cut": ({ node, note }) => {
    const to = note.match(/Move it to x (-?\d{1,5}), y (-?\d{1,5})/)
    return to === null ? undefined : `update({ target: "${node!}", box: { x: ${to[1]!}, y: ${to[2]!} } })`
  },
  "balloon-on-face": ({ node, note }) => balloonMove(node!, note),
  "balloon-on-balloon": ({ node, note }) => balloonMove(node!, note),
  "balloon-order": ({ node, note }) => {
    const swap = note.match(/move it (to x .+?) and .+?\(([a-z0-9]+:\d{1,9})\) (to x .+?)\.$/)
    return swap === null ? undefined : `${balloonMove(node!, swap[1]!)}\n${balloonMove(swap[2]!, swap[3]!)}`
  },
  "source-moves": ({ node, note }) => {
    const [, way, px] = note.match(/move it (down|up) (\d+) px/)!
    return `shift([nodeOf("${node!}")], ${String(signed(way!, px!))})`
  },
  "small-text": ({ node, note }) => {
    const size = note.match(/set size: (\d+)/)![1]!
    const wide = note.match(/widen its box to (\d+) px/)?.[1]
    const keep = note.match(/cut them to about (\d+) characters/)?.[1]
    if (wide !== undefined) return `update({ target: "${node!}", size: ${size}, box: { w: ${wide} } })`
    if (keep === undefined) return `update({ target: "${node!}", size: ${size} })`
    return `const words = nodeOf("${node!}").text.split(" ")
update({ target: "${node!}", size: ${size}, text: words.filter((_, at) => words.slice(0, at + 1).join(" ").length <= ${keep}).join(" ") })`
  },
  "lone-word": ({ node, note }) => {
    const extra = note.match(/widen its box by (\d+) px/)?.[1]
    return extra === undefined
      ? undefined
      : `update({ target: "${node!}", box: { w: nodeOf("${node!}").box.w + ${extra} } })`
  },
  overflow: ({ node, note }) => {
    const tall = note.match(/make the box at least (\d+) tall/)?.[1]
    if (tall !== undefined) return `update({ target: "${node!}", box: { h: ${tall} } })`
    const more = note.match(/give it (\d+) px more (width|height)/)
    if (more === null) return undefined
    const side = more[2] === "width" ? "w" : "h"
    return `update({ target: "${node!}", box: { ${side}: nodeOf("${node!}").box.${side} + ${more[1]!} } })`
  },
  "rule-crosses-text": ({ note }) => {
    const rule = ids(note.match(/the thin rule (\S+)/)?.[1] ?? "")[0]
    const to = note.match(/move the rule to ([xy]) (-?\d+)/)
    return rule === undefined || to === null
      ? undefined
      : `update({ target: "${rule}", box: { ${to[1]!}: ${to[2]!} } })`
  },
  "off-scale": ({ node, note }) => {
    const style = note.match(/the nearest text style is (\w+) \((\d+)\)/)
    if (style !== null) return `update({ target: "${node!}", textStyle: "${style[1]!}", size: ${style[2]!} })`
    const corner = note.match(/the nearest is (\d+)/)?.[1]
    return corner === undefined ? undefined : `update({ target: "${node!}", radius: ${corner} })`
  },
  "off-palette": ({ node, note }) => {
    const [, color, to] = note.match(/(#[0-9a-f]{6}) is not a theme colour.+the nearest is (\w+)/)!
    return `const n = nodeOf("${node!}")
update({ target: "${node!}", ...(n.fill === "${color!}" ? { fill: "${to!}" } : { color: "${to!}" }) })`
  },
  "em-dash": ({ node, note }) => {
    if (note.includes("a lone dash marks a missing value"))
      return `update({ target: "${node!}", text: nodeOf("${node!}").text.replace(/[\\u2013\\u2014]/, "n/a") })`
    const [, words, to] = note.match(/"(.+?)" uses .+?; write "(.+?)"/)!
    return `update({ target: "${node!}", text: nodeOf("${node!}").text.replace(${JSON.stringify(words)}, ${JSON.stringify(to)}) })`
  },
  "middle-dot": ({ node, note }) => {
    const [, words, to] = note.match(/"(.+?)" joins labels .+?; write "(.+?)"/)!
    return `update({ target: "${node!}", text: nodeOf("${node!}").text.replace(${JSON.stringify(words)}, ${JSON.stringify(to)}) })`
  },
  "accent-bar": ({ node, note }) =>
    note.includes("Delete it") ? `remove({ target: "${node!}" })` : `update({ target: "${node!}", strokeWidth: 0 })`,
  "icon-off-style": ({ node }) => `remove({ target: "${node!}" })`,
  "missing-image": ({ node }) => `remove({ target: "${node!}" })`,
  "stale-number": ({ node }) => `update({ target: "${node!}", release: ["text"] })`,
  "brand-contrast": ({ note }) => {
    const shade = note.match(/Set accent1 to (#[0-9a-f]{6})/)?.[1]
    return shade === undefined ? undefined : `variables({ colors: { accent1: "${shade}" } })`
  },
  "line-crossing": ({ note }) => {
    const swap = note.match(/swap the places of (.+?) and (.+?) so they clear/)
    if (swap === null) return undefined
    const [a, b] = [ids(swap[1]!).at(-1)!, ids(swap[2]!).at(-1)!]
    return `const [a, b] = [nodeOf("${a}"), nodeOf("${b}")]
update({ target: a.id, box: { x: b.box.x, y: b.box.y } })
update({ target: b.id, box: { x: a.box.x, y: a.box.y } })`
  },
  "figure-hairline-gap": figureMove,
  "figure-sunk": figureMove,
  "figure-unsupported": figureMove,
  "figure-near-miss": figureMove,
  "figure-buried": figureMove,
  "figure-poking": (said, script) => {
    const moved = said.note.match(/Move "(.+?)" along ([+-])([xyz]) by ([\d.]+)/)
    if (moved === null) return undefined
    const [, name, sign, axis, by] = moved
    const host = said.note.match(/give "(.+?)" a glass material/)?.[1]
    const figure = figureOf(script) as Figure & { studio: { materials: { name: string }[] } }
    for (const part of figure.parts) {
      if (part.name === name && part.at !== undefined)
        part.at["xyz".indexOf(axis!)] = Number(
          (part.at["xyz".indexOf(axis!)]! + (sign === "-" ? -1 : 1) * Number(by)).toFixed(3),
        )
      if (part.name === host) Object.assign(part, { material: "Clear" })
    }
    const materials = [...figure.studio.materials, ...(host === undefined ? [] : [{ name: "Clear", finish: "glass" }])]
    return `update({ target: "${said.node!}", props: { parts: ${JSON.stringify(figure.parts)}, studio: ${JSON.stringify({ ...figure.studio, materials })} } })`
  },
  "figure-arrow-buried": figureMove,
  "figure-floating": (said, script) => {
    const found = said.note.match(
      /^(.+?) (?:\(\d+ copies\) )?touch(?:es)? no other part.+Move (?:it|them) by \[([^\]]+)\]/,
    )
    if (found === null) return undefined
    const names = new Set([...found[1]!.matchAll(/"(.+?)"/g)].map(([, each]) => each))
    const move = found[2]!.split(", ").map(Number)
    const figure = figureOf(script)
    for (const part of figure.parts)
      if (names.has(part.name))
        part.at = [0, 1, 2].map((axis) => Number(((part.at?.[axis] ?? 0) + move[axis]!).toFixed(3)))
    return `update({ target: "${said.node!}", props: { parts: ${JSON.stringify(figure.parts)} } })`
  },
  "figure-hanging": figureMove,
  "figure-pin-off": (said, script) => {
    const section = said.note.match(/studio\.section (\{.+?\}) \(/)?.[1]
    if (section === undefined) return undefined
    const figure = figureOf(script)
    return `update({ target: "${said.node!}", props: { studio: ${JSON.stringify({ ...figure.studio, section: JSON.parse(section) })} } })`
  },
  "figure-detail-off": (said, script) => {
    const [, name, length] = said.note.match(/: "([^"]+)" runs past the edge.+Shorten its length to ([\d.]+)/)!
    const figure = figureOf(script)
    for (const part of figure.parts) if (part.name === name) part.length = Number(length)
    return `update({ target: "${said.node!}", props: { parts: ${JSON.stringify(figure.parts)} } })`
  },
  "figure-arrow-backward": (said, script) => {
    const [, name, move] = said.note.match(/: "([^"]+)" is named for .+Set its move to "(\w+)"/)!
    const figure = figureOf(script)
    for (const part of figure.parts) if (part.name === name) part.move = move!
    return `update({ target: "${said.node!}", props: { parts: ${JSON.stringify(figure.parts)} } })`
  },
  "figure-print-font": (said, script) => {
    const [, name, font] = said.note.match(/"([^"]+)" prints .+Set its font to "([^"]+)"/)!
    const figure = JSON.parse(script.match(/insert\((\{.*\})\)/)![1]!.replace('"parent":s,', "")) as {
      parts: { name: string; print?: { font?: string }[] }[]
    }
    for (const part of figure.parts) if (part.name === name) for (const print of part.print ?? []) print.font = font!
    return `update({ target: "${said.node!}", props: { parts: ${JSON.stringify(figure.parts)} } })`
  },
  "figure-arrow-unseen": ({ node, note }) => {
    const [, azimuth, elevation] = note.match(/camera to \{ azimuth: (-?[\d.]+), elevation: (-?[\d.]+) \}/)!
    return `update({ target: "${node!}", props: { camera: { azimuth: ${azimuth!}, elevation: ${elevation!} } } })`
  },
  "figure-stand": (said, script) => {
    const gone = new Set(
      [...said.note.slice(0, said.note.indexOf(" from the figure")).matchAll(/"(.+?)"/g)].map(([, each]) => each),
    )
    const figure = figureOf(script)
    return `update({ target: "${said.node!}", props: { parts: ${JSON.stringify(figure.parts.filter(({ name }) => !gone.has(name)))} } })`
  },
  "low-contrast": "names no colour: the theme colour farthest from the fill is for the agent to pick",
  "brand-hue": "names a distance in hue, not a colour",
  "panel-number": "asks the agent to pick which of two figures is wrong",
  "squeezed-chart": "asks for more height and for words moved, with no box",
  placeholder: "asks for the real words, which only the brief holds",
  overlap: "asks to move one layer clear of another, with no place",
  "off-slide": "asks to bring the layer back, with no place",
  "broken-word": "asks for room or fewer words, with no width",
  "off-font": "names the deck's fonts, not which one this layer takes",
  "font-pair": "names a choice of fonts, not one",
  "low-resolution": "asks for a larger picture or a smaller layer, with no size",
  "line-crosses-text": "asks to move a layer clear, with no place",
  "line-behind-box": "asks to route around a box, with no route",
  "line-bends": "asks to reroute, with no route",
  "line-corner": "asks to move an end along a side, with no point",
  "block-edits-dropped": "asks the agent to tell the person",
  "block-detached": "asks to undo the call, which the corpus does not replay",
  "figure-slabs": "asks for the real machine's parts",
  "figure-title-part": "asks for a part drawn from the real machine or new title words",
  "figure-label-hidden": "asks to turn the camera, with no angle",
  "figure-small": "offers a choice of a wider block, pins on one side or a turned camera",
  "figure-arrows-outside": "asks for a new arrow, with no place",
}

const kinds = findingKinds()
const faulty = corpus().filter(({ finds }) => finds !== undefined)
const deepest = 3

const keyOf = ({ code, node }: Said) => `${code} ${node ?? ""}`
const saidOf = (said: Said) => `${keyOf(said)} ${said.note}`
const shown = (said: Said) => `${said.code}: ${said.note}`
const callOf = (said: Said, script: string) => {
  const how = follow[said.code]
  return typeof how === "function" ? how(said, script) : undefined
}

async function replay(built: Reader, calls: readonly string[]): Promise<Heard> {
  const read = built.copy()
  let heard: Heard = { refused: "no call" }
  for (const call of calls) heard = await read(`${tools}${call}`)
  return heard
}

const changed = (now: readonly Said[], then: readonly Said[], first: Said) => {
  const was = new Set(then.map(saidOf))
  return now.filter((each) => !was.has(saidOf(each)) && keyOf(each) !== keyOf(first))
}

async function stays(built: Reader, script: string, first: Said, calls: readonly string[], heard: Heard) {
  let now = heard
  let done = calls
  for (;;) {
    if ("refused" in now)
      return [`${first.code}: its fix was refused after ${String(done.length - 1)} more: ${now.refused}`]
    const again = now.found.find((each) => keyOf(each) === keyOf(first))
    if (again === undefined) return []
    const call = callOf(again, script)
    if (call === undefined) return []
    if (done.length >= deepest)
      return [`${first.code} stays after following its fix ${String(done.length)} times: ${shown(again)}`]
    done = [...done, call]
    now = await replay(built, done)
  }
}

async function backAgain(
  built: Reader,
  script: string,
  first: Said,
  calls: readonly string[],
  seen: readonly Said[],
  then: readonly Said[],
) {
  if (calls.length >= deepest) return []
  const back: string[] = []
  for (const said of changed(seen, then, first)) {
    const call = callOf(said, script)
    if (call === undefined) continue
    const heard = await replay(built, [...calls, call])
    if ("refused" in heard) {
      back.push(`${said.code}: its fix was refused after following ${first.code}: ${heard.refused}`)
      continue
    }
    const again = heard.found.find((each) => keyOf(each) === keyOf(first))
    if (again !== undefined) back.push(`${first.code} came back after following ${said.code}: ${shown(again)}`)
    else back.push(...(await backAgain(built, script, first, [...calls, call], heard.found, seen)))
  }
  return back
}

beforeAll(async () => {
  await loadFontLayout()
})

describe("following a finding's fix raises no other finding", () => {
  it("every finding kind says how it is followed, or why its fix names no call", () => {
    expect(kinds.filter((kind) => !(kind in follow))).toEqual([])
    expect(Object.keys(follow).filter((kind) => !kinds.includes(kind))).toEqual([])
  })

  it.for(faulty.filter(({ finds }) => finds!.includes("empty-band")))(
    "an edit to one slide words its band as findings() does: $name",
    { timeout: 300_000 },
    async ({ script }) => {
      const built = await corpusDeck()
      const before = await built(`${prelude}\n${script}`)
      if ("refused" in before) throw new Error(before.refused)
      for (const { node } of before.found.filter(({ code }) => code === "empty-band")) {
        const heard =
          await built.copy()(`const [first] = get({ target: "${node!}" }).nodes.filter((n) => n.parent === "${node!}" && n.textStyle !== "title" && n.textStyle !== "caption")
update({ target: first.id, box: { y: first.box.y + 1 } })`)
        if ("refused" in heard) throw new Error(heard.refused)
        expect(heard.found.filter((each) => keyOf(each) === `empty-band ${node!}`).map(shown)).toHaveLength(1)
      }
    },
  )

  it.for(faulty)("$name", { timeout: 300_000 }, async ({ file, name, script }) => {
    const built = await corpusDeck()
    const before = await built(`${prelude}\n${script}`)
    if ("refused" in before) throw new Error(`${file}: "${name}" was refused: ${before.refused}`)
    const had = new Set(before.found.map(keyOf))
    const raised: string[] = []
    for (const said of before.found) {
      const call = callOf(said, script)
      if (call === undefined) continue
      const after = await replay(built, [call])
      if ("refused" in after) {
        raised.push(`${said.code}: its fix was refused: ${after.refused}\n  fix: ${said.note}`)
        continue
      }
      const fresh = after.found.filter((each) => !had.has(keyOf(each)) && !before.hidden.includes(each.code))
      const gap =
        said.code === "empty-band" ? after.found.filter((each) => keyOf(each) === `body-gap ${said.node!}`) : []
      const back = after.found.some((each) => keyOf(each) === keyOf(said))
        ? await stays(built, script, said, [call], after)
        : await backAgain(built, script, said, [call], after.found, before.found)
      for (const each of [...fresh, ...gap]) raised.push(`${said.code} -> ${shown(each)}\n  fix: ${said.note}`)
      for (const each of back) raised.push(`${each}\n  fix: ${said.note}`)
    }
    expect(raised, `${file}: "${name}"`).toEqual([])
  })
})
