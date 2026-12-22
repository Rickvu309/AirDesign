import { describe, expect, it } from "vitest"
import { type Intent, bytesOf, descendantsOf, propOf } from "@airdesign/doom"
import { agentReadFixture, board } from "@airdesign/doom/testing"
import { readForAgent } from "./agent-read.js"

const { apply, build, hex, ids, more, richDeck } = agentReadFixture
const change = (value: Record<string, unknown>) => value as Intent
const lines = (text: string) => text.split("\n")

describe("readForAgent", () => {
  const doom = build(
    build(
      richDeck(),
      change({
        op: "update",
        target: ids.card,
        fill: "accent2",
        stroke: hex(0xaabbcc).toUpperCase(),
        strokeWidth: 3,
        radius: 12,
        effect: "soft",
        name: "Revenue card",
        layout: "column",
        gap: 10,
        padding: 20,
      }),
    ),
    change({
      op: "update",
      target: ids.title,
      text: "Revenue **up**\n\n- a\n- b",
      textStyle: "heading",
      color: "accent1",
      align: "center",
    }),
  )
  const read = lines(readForAgent(doom, "all"))

  it("lists no layouts: a slide add takes no layout", () => {
    expect(read.some((line) => line.startsWith("layouts"))).toBe(false)
  })

  it("prints one line per node, in slide order and tree order, indented under its parent", () => {
    const ids_ = read.map((line) => line.trim().split(" ")[0])
    expect(ids_).toEqual([
      "slide",
      ids.card,
      ids.title,
      ids.side,
      ids.caption,
      more.frame,
      more.line,
      more.icon,
      "slide",
      more.titled,
    ])
    expect(read[0]).toBe(`slide ${ids.slide} "Slide 1" group=${ids.row}`)
    expect(read[1]!.startsWith("  ")).toBe(true)
    expect(read[2]!.startsWith("    ")).toBe(true)
  })

  it("says what each node is in the words the agent writes, with its place and size", () => {
    expect(read[1]).toBe(
      `  ${ids.card} frame @100,0 200x100 name="Revenue card" fill=accent2 stroke=${hex(0xaabbcc)} strokeWidth=3 radius=12 effect=soft layout=column gap=10 padding=20`,
    )
    expect(read[2]).toBe(
      `    ${ids.title} text 200x100 style=heading resize=height align=center color=accent1 text="Revenue **up**\\n\\n- a\\n- b"`,
    )
  })

  it("names a shape's outline in the word the agent sets, and says nothing for a rectangle", () => {
    const starred = build(doom, change({ op: "update", target: ids.caption, shape: "star5" }))
    expect(readForAgent(starred, "all")).toContain(" shape=star5")
    expect(
      readForAgent(build(doom, change({ op: "update", target: ids.caption, shape: "rect" })), "all"),
    ).not.toContain("shape=")
  })

  it("summarizes a path and shows its commands on request", () => {
    const d = "M0 0L1 1"
    const withPath = apply(doom, [
      { node: ids.caption, prop: "geometry", value: { kind: "path", d, fillStroke: true } },
    ])
    const line = lines(readForAgent(withPath, "all")).find((line) => line.trim().startsWith(ids.caption))
    expect(line).toMatch(new RegExp(`${ids.caption} path @-?\\d+,-?\\d+ \\d+x\\d+`))
    expect(line).toContain("fillStroke=true")
    expect(line).not.toContain("d=")
    expect(readForAgent(withPath, "all", undefined, ids.caption)).toContain(`d="${d}"`)
  })

  it("leaves out what is the default: the plain ink colour and a padding of nothing", () => {
    const plain = readForAgent(
      build(richDeck(), change({ op: "insert", kind: "frame", parent: more.slide2, layout: "row" })),
      [more.slide2],
    )
    expect(plain).not.toContain("color=text ")
    expect(plain).not.toContain("padding=0")
    expect(plain).toContain("layout=row gap=24")
  })

  it("names a plot's two scales", () => {
    const plotted = apply(doom, [
      {
        node: ids.card,
        prop: "layout",
        value: {
          mode: "plot",
          x: { kind: "band", count: 6, share: 0.6, max: 64 },
          y: { kind: "linear", min: -30, max: 412.5 },
          padding: { t: 72, r: 0, b: 0, l: 0 },
        },
      },
    ])
    const line = lines(readForAgent(plotted, "all")).find((line) => line.trim().startsWith(ids.card))
    expect(line).toContain("layout=plot x=band:6 y=linear:-30..412.5 padding=72,0,0,0")
  })

  it("names a graph's direction, arrangement and gaps", () => {
    const graphed = apply(doom, [
      {
        node: ids.card,
        prop: "layout",
        value: {
          mode: "graph",
          direction: "down",
          arrange: "ranks",
          rankGap: 48,
          gap: 64,
          padding: { t: 0, r: 0, b: 0, l: 160 },
        },
      },
    ])
    const line = lines(readForAgent(graphed, "all")).find((line) => line.trim().startsWith(ids.card))
    expect(line).toContain("layout=graph direction=down arrange=ranks gap=64 rankGap=48 padding=0,0,0,160")
  })

  it("names a layer's min and max size", () => {
    const limited = apply(doom, [
      { node: ids.card, prop: "sizing", value: { w: "fill", h: "hug", minH: 72, maxW: 360 } },
    ])
    const line = lines(readForAgent(limited, "all")).find((line) => line.trim().startsWith(ids.card))
    expect(line).toContain("maxW=360 minH=72")
  })

  it("names a grid's tracks, a cell, stroke sides, stacked fills and every effect", () => {
    const laid = apply(doom, [
      {
        node: ids.card,
        prop: "layout",
        value: {
          mode: "grid",
          columns: [{ fr: 1 }, { px: 240 }, "hug"],
          rows: [{ fr: 1 }, { fr: 1 }],
          gap: 16,
          padding: { t: 8, r: 8, b: 8, l: 8 },
        },
      },
      { node: ids.card, prop: "cell", value: { row: 1, col: 2, colSpan: 2 } },
      { node: ids.card, prop: "sizing", value: { w: "fill", h: "hug" } },
    ])
    const styled = build(
      laid,
      change({
        op: "update",
        target: ids.card,
        stroke: "accent1",
        strokeSides: { b: 4 },
        fill: ["accent2", { color: "text", opacity: 0.4 }],
        backgroundBlur: 20,
        dropShadow: { color: "text", x: 0, y: 24, blur: 48, spread: -8, opacity: 0.2 },
      }),
    )
    const line = lines(readForAgent(styled, "all")).find((line) => line.trim().startsWith(ids.card))
    expect(line).toContain("layout=grid columns=1fr,240px,hug rows=2 gap=16 padding=8")
    expect(line).toContain("cell=1,2/1x2")
    expect(line).toContain("strokeSides=0,0,4,0")
    expect(line).toContain("fill=accent2,text@0.4")
    expect(line).toContain("backgroundBlur=20 dropShadow=text,0,24,48,-8@0.2")
  })

  it("names a layer's sizing and a flow's align when that layer is read on its own", () => {
    const placed = apply(doom, [
      {
        node: ids.card,
        prop: "layout",
        value: { mode: "row", gap: 8, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-right" },
      },
      { node: ids.card, prop: "sizing", value: { w: "hug", h: "fill" } },
    ])
    const own = lines(readForAgent(placed, "all", undefined, ids.card)).find((line) => line.trim().startsWith(ids.card))
    expect(own).toContain("align=center-right sizing=hug,fill")
    const all = lines(readForAgent(placed, "all")).find((line) => line.trim().startsWith(ids.card))
    expect(all).not.toContain("sizing=")
    expect(all).not.toContain("align=")
  })

  it("names a frame, a line, an icon and a role", () => {
    const frame = read.find((line) => line.includes(more.frame))!
    expect(frame).toContain(`${more.frame} frame`)
    expect(read.find((line) => line.includes(more.line))).toBe(
      `  ${more.line} line @100,200 300x0 from=100,200 to=400,200`,
    )
    expect(read.find((line) => line.includes(more.icon))).toBe(`  ${more.icon} icon @900,200 96x96 icon=star`)
    expect(read.find((line) => line.includes(more.titled))).toContain(`${more.titled} text:title @50,50 600x90`)
  })

  it("reads only the slides asked for, and says so for an id that is no slide", () => {
    expect(lines(readForAgent(doom, [more.slide2]))).toEqual([
      `slide ${more.slide2} "Slide 2" group=${ids.row}`,
      expect.stringContaining(more.titled),
    ])
    expect(readForAgent(doom, ["z:9" as never])).toContain("z:9 missing")
  })

  it("shows the solved box of a laid-out child, and leaves its place out when none was solved", () => {
    expect(read[2]).not.toContain("@")
    const solved = new Map([[ids.title, { x: 11, y: 12, w: 13, h: 14, rotation: 0, flipH: false, flipV: false }]])
    expect(lines(readForAgent(doom, [ids.slide], solved))[2]).toContain("@11,12 13x14")
  })
})

describe("readForAgent reads back what update sets", () => {
  it("prints a layer's link and a frame's clip as the fields that set them", () => {
    const linked = build(richDeck(), change({ op: "update", target: ids.title, link: "example.com/q3" }))
    const jumps = build(linked, change({ op: "update", target: more.titled, link: ids.slide }))
    const clipped = build(jumps, change({ op: "update", target: more.frame, clip: true }))
    const read = lines(readForAgent(clipped, "all"))
    const of = (id: string) => read.find((line) => line.includes(`${id} `))
    expect(of(ids.title)).toContain('link="https://example.com/q3"')
    expect(of(more.titled)).toContain(`link="${ids.slide}"`)
    expect(of(more.frame)).toContain(" clip")
    const loose = lines(readForAgent(build(clipped, change({ op: "update", target: more.frame, clip: false })), "all"))
    expect(loose.find((line) => line.includes(`${more.frame} `))).not.toContain("clip")
    const unlinked = build(clipped, change({ op: "update", target: ids.title, link: "none" }))
    expect(lines(readForAgent(unlinked, "all")).find((line) => line.includes(`${ids.title} `))).not.toContain("link=")
  })
})

describe("readForAgent of a line", () => {
  it("names the layer and side each attached end follows, and a route that is not straight", () => {
    const doom = build(
      richDeck(),
      change({
        op: "update",
        target: more.line,
        from: { layer: ids.card, side: "bottom" },
        route: "curve",
        arrow: true,
      }),
    )
    const line = lines(readForAgent(doom, "all")).find((each) => each.includes(more.line))
    expect(line).toContain(`from=${ids.card}:bottom to=400,200 route=curve arrow`)
  })

  it("reads free ends back as the points that set them, so opposite lines read apart", () => {
    const rising = build(
      richDeck(),
      change({ op: "update", target: more.line, from: { x: 100, y: 300 }, to: { x: 300.5, y: 100 } }),
    )
    const line = lines(readForAgent(rising, "all")).find((each) => each.includes(more.line))
    expect(line).toContain("from=100,300 to=300.5,100")
    const half = build(richDeck(), change({ op: "update", target: more.line, from: { layer: ids.card, side: "top" } }))
    expect(lines(readForAgent(half, "all")).find((each) => each.includes(more.line))).toContain(
      `from=${ids.card}:top to=400,200`,
    )
  })

  it("reads an elbow's lane back as the field that set it", () => {
    const doom = build(
      richDeck(),
      change({ op: "update", target: more.line, from: { layer: ids.card, side: "bottom" }, route: "elbow", lane: 300 }),
    )
    const line = lines(readForAgent(doom, "all")).find((each) => each.includes(more.line))
    expect(line).toContain(`from=${ids.card}:bottom to=400,200 route=elbow lane=300`)
  })

  it("reads a line's label and where it sits back as the fields that set them", () => {
    const doom = build(richDeck(), change({ op: "update", target: more.line, text: "Sends orders", labelAt: 0.3 }))
    const line = lines(readForAgent(doom, "all")).find((each) => each.includes(more.line))
    expect(line).toContain("labelAt=0.3")
    expect(line).toContain('text="Sends orders"')
  })

  it("reads a line's gap back as the field that set it, and shows none on a line that never asked", () => {
    const before = lines(readForAgent(richDeck(), "all")).find((each) => each.includes(more.line))
    expect(before).not.toContain("gap=")
    const doom = build(richDeck(), change({ op: "update", target: more.line, gap: 12 }))
    const line = lines(readForAgent(doom, "all")).find((each) => each.includes(more.line))
    expect(line).toContain("gap=12")
  })

  it("rounds fractional attachments and omits a centered attachment", () => {
    const doom = apply(richDeck(), [
      {
        node: more.line,
        prop: "geometry",
        value: {
          kind: "line",
          start: { node: ids.card, site: "b", along: 0.5205479452054794 },
          end: { node: ids.title, site: "t", along: 0.5 },
          route: "straight",
          arrows: ["none", "none"],
        },
      },
    ])
    const line = lines(readForAgent(doom, "all")).find((each) => each.includes(more.line))
    expect(line).toContain(`from=${ids.card}:bottom@0.52 to=${ids.title}:top`)
    expect(line).not.toContain(`to=${ids.title}:top@`)
  })

  it("reads a start arrowhead and a named end arrowhead back as the fields that set them", () => {
    const doom = build(richDeck(), change({ op: "update", target: more.line, startArrow: "circle", arrow: "triangle" }))
    const line = lines(readForAgent(doom, "all")).find((each) => each.includes(more.line))
    expect(line).toContain("startArrow=circle")
    expect(line).toContain("arrow=triangle")
  })

  it.each([
    ["exactly-one", "zero-or-many"],
    ["zero-or-one", "one-or-many"],
  ] as const)("changes and reads back %s and %s through the agent fields", (startArrow, arrow) => {
    const doom = build(richDeck(), change({ op: "update", target: more.line, startArrow, arrow }))
    const line = lines(readForAgent(doom, "all")).find((each) => each.includes(more.line))
    expect(line).toContain(`startArrow=${startArrow}`)
    expect(line).toContain(`arrow=${arrow}`)
  })
})

describe.each(["together", "per-slide"] as const)("the board deck brief, sent %s", (mode) => {
  it("reads back in under 3,000 tokens, every node on a line of its own", () => {
    const { doom, slides } = board(mode)
    const read = readForAgent(doom, "all")
    expect(Math.ceil(bytesOf(read) / 4)).toBeLessThan(3_000)
    const count = slides.reduce((sum, slide) => sum + 1 + descendantsOf(doom, slide).length, 0)
    expect(read.split("\n")).toHaveLength(count)
  })
})

describe("readForAgent reports the saved look", () => {
  it("leaves out a picture's fit only when it is the fit a new picture gets", () => {
    const asset = "a".repeat(64)
    const read = (fit: "fit" | "fill") =>
      lines(
        readForAgent(
          apply(richDeck(), [{ node: ids.caption, prop: "fills", value: [{ kind: "image", asset, fit }] }]),
          [ids.slide],
        ),
      ).find((line) => line.includes(ids.caption))
    expect(read("fit")).toMatch(new RegExp(`fill=image:${asset}$`))
    expect(read("fill")).toContain(`fill=image:${asset}/fill`)
  })

  it("words a picture's recolor in the colour an agent sends back", () => {
    const asset = "a".repeat(64)
    const recolored = build(
      apply(richDeck(), [{ node: ids.caption, prop: "fills", value: [{ kind: "image", asset, fit: "fit" }] }]),
      change({ op: "update", target: ids.caption, recolor: "text2-20" }),
    )
    const line = lines(readForAgent(recolored, [ids.slide])).find((line) => line.includes(ids.caption))
    expect(line).toContain(`fill=image:${asset}/recolor(text2-20)`)
  })

  it("words picture crops, paint and effects", () => {
    const asset = "a".repeat(64)
    const picture = build(
      apply(richDeck(), [{ node: ids.caption, prop: "fills", value: [{ kind: "image", asset, fit: "fill" }] }]),
      change({
        op: "update",
        target: ids.caption,
        crop: { left: 10, top: 0, right: 30, bottom: 25 },
        stroke: "text-25",
        dash: "dot",
        mask: true,
        rotation: 15,
        flip: "h",
        blur: 8,
        innerShadow: { color: "accent1", x: 0, y: 2, blur: 4, spread: 0 },
      }),
    )
    const line = lines(readForAgent(picture, [ids.slide])).find((line) => line.includes(ids.caption))
    expect(line).toContain("r=15 flip=h")
    expect(line).toContain(`fill=image:${asset}/crop(10,0,30,25)`)
    expect(line).toContain("stroke=text-25")
    expect(line).toContain("dash=dot")
    expect(line).toContain("mask")
    expect(line).toContain("blur=8")
    expect(line).toContain("innerShadow=accent1,0,2,4,0")

    const tinted = build(
      picture,
      change({ op: "update", target: ids.caption, fill: { gradient: ["accent1", "accent2+40"], angle: 90 } }),
    )
    expect(readForAgent(tinted, [ids.slide])).toContain("fill=gradient(accent1>accent2+40@90)")
    const radial = build(
      picture,
      change({ op: "update", target: ids.caption, fill: { gradient: ["accent1", "background"], radial: true } }),
    )
    expect(readForAgent(radial, [ids.slide])).toContain("fill=radial(accent1>background)")
  })

  it("words a person's gradient stops so the agent can write the same gradient back", () => {
    const stops = [
      { at: 0, color: { var: "text" } },
      { at: 0.6, color: { var: "text" } },
      { at: 1, color: { var: "accent1" } },
    ]
    const fills = [{ kind: "gradient", shape: "linear", angle: 90, stops, opacity: 0.8 }]
    const person = apply(richDeck(), [{ node: ids.caption, prop: "fills", value: fills }])
    expect(readForAgent(person, [ids.slide])).toContain("fill=gradient(text>text>accent1@90)/stops(0,0.6,1)@0.8")
    const agent = build(
      richDeck(),
      change({
        op: "update",
        target: ids.caption,
        fill: { gradient: ["text", "text", "accent1"], stops: [0, 0.6, 1], angle: 90, opacity: 0.8 },
      }),
    )
    expect(propOf(agent.nodes.get(ids.caption), "fills")).toEqual(fills)
  })

  it("words a skipped slide, its transition and its notes", () => {
    const deck = build(
      richDeck(),
      change({
        op: "update",
        target: ids.slide,
        skipped: true,
        transition: { kind: "fade", ms: 400 },
        notes: "Open with the number.\nThen the why.",
      }),
    )
    expect(lines(readForAgent(deck, [ids.slide]))[0]).toContain(
      'skipped transition=fade/400 notes="Open with the number.\\nThen the why."',
    )
    const shown = build(deck, change({ op: "update", target: ids.slide, skipped: false }))
    expect(lines(readForAgent(shown, [ids.slide]))[0]).not.toContain("skipped")
  })

  it("words text overrides, including fractions without binary rounding noise", () => {
    const deck = build(
      richDeck(),
      change({
        op: "update",
        target: ids.title,
        align: "justify",
        alignV: "bottom",
        color: "accent1+40",
        size: 72,
        weight: "SemiBold",
        font: "Inter",
        lineHeight: 1.15,
        letterSpacing: -0.25,
        opacity: 0.25,
        spaceBefore: 0.1 + 0.2,
        spaceAfter: 0.125,
        case: "upper",
        underline: true,
        strike: true,
        box: { h: 400 },
      }),
    )
    const line = lines(readForAgent(deck, [ids.slide])).find((line) => line.includes(ids.title))
    expect(line).toContain("opacity=0.25")
    expect(line).toContain('resize=fixed align=justify color=accent1+40 size=72 font="Inter" weight=SemiBold')
    expect(line).toContain(
      "letterSpacing=-0.25 case=upper underline strike lineHeight=1.15 alignV=bottom spaceBefore=0.3 spaceAfter=0.125",
    )
    const bold = build(deck, change({ op: "update", target: ids.title, weight: "Bold" }))
    expect(readForAgent(bold, [ids.slide])).toContain("weight=Bold")
    const regular = build(deck, change({ op: "update", target: ids.title, weight: "Regular" }))
    expect(readForAgent(regular, [ids.slide])).toContain("weight=Regular")
  })
})
