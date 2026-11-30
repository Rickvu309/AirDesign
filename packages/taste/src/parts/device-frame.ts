import type { ColorVar } from "@airdesign/doom"

import { choice, emphasis, text } from "../block-props.js"
import type { Child, TemplateNode } from "../block-tree.js"
import { definePart } from "./define-part.js"

export const devices = ["browser", "laptop", "phone", "none"] as const

type Named = `{${string}}`
type Settings = {
  readonly radius: Named
  readonly weight: Named
  readonly outline: Named
  readonly chrome: ColorVar
  readonly shell: ColorVar
  readonly keyboard: ColorVar
  readonly bar: Named
  readonly dot: Named
  readonly gap: Named
  readonly inset: Named
  readonly address: Named
  readonly pill: Named
  readonly bezel: Named
  readonly base: Named
  readonly overhang: Named
  readonly corner: Named
  readonly glass: Named
}

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const fill = { w: "fill", h: "fill" } as const
const sized = (w: Named | 0, h: Named) => ({ x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false })
const edged = ({ outline, weight }: Settings) =>
  ({
    strokes: [{ kind: "solid", color: outline }],
    stroke: { weight, align: "inside", dash: "solid" },
  }) as const
const inset = (side: Named) => ({ t: side, r: side, b: side, l: side })

const screen = (name: string, content: readonly Child[], radius: Named | 0 | readonly (Named | 0)[]): TemplateNode => ({
  type: "frame",
  name: `${name} screen`,
  props: {
    sizing: fill,
    radius,
    clip: true,
    layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
  },
  children: content,
})

const dot = (name: string, settings: Settings): TemplateNode => ({
  type: "shape",
  name,
  props: {
    geometry: { kind: "ellipse" },
    box: sized(settings.dot, settings.dot),
    sizing: { w: "fixed", h: "fixed" },
    fills: [{ kind: "solid", color: settings.outline }],
  },
})

function browser(name: string, settings: Settings, content: readonly Child[]): TemplateNode {
  const { radius, weight, chrome, bar, gap, address, pill } = settings
  return {
    type: "frame",
    name,
    props: {
      sizing: fill,
      radius,
      clip: true,
      ...edged(settings),
      layout: { mode: "column", gap: 0, padding: inset(weight), align: "top-left" },
    },
    children: [
      {
        type: "frame",
        name: `${name} bar`,
        props: {
          box: sized(0, bar),
          sizing: { w: "fill", h: "fixed" },
          fills: [{ kind: "solid", color: { var: chrome } }],
          layout: {
            mode: "row",
            gap,
            padding: { t: 0, r: settings.inset, b: 0, l: settings.inset },
            align: "center-left",
          },
        },
        children: [
          dot(`${name} dot 1`, settings),
          dot(`${name} dot 2`, settings),
          dot(`${name} dot 3`, settings),
          {
            type: "shape",
            name: `${name} address`,
            props: {
              geometry: { kind: "rect" },
              box: sized(0, address),
              sizing: { w: "fill", h: "fixed" },
              radius: pill,
              fills: [{ kind: "solid", color: { var: "background" } }],
            },
          },
        ],
      },
      screen(name, content, 0),
    ],
  }
}

function laptop(name: string, settings: Settings, content: readonly Child[]): TemplateNode {
  const { radius, shell, keyboard, bezel, base, overhang } = settings
  return {
    type: "frame",
    name,
    props: { sizing: fill, layout: { mode: "column", gap: 0, padding: flat, align: "top-center" } },
    children: [
      {
        type: "frame",
        name: `${name} lid room`,
        props: {
          sizing: fill,
          layout: { mode: "row", gap: 0, padding: { t: 0, r: overhang, b: 0, l: overhang }, align: "top-left" },
        },
        children: [
          {
            type: "frame",
            name: `${name} lid`,
            props: {
              sizing: fill,
              radius: [radius, radius, 0, 0],
              fills: [{ kind: "solid", color: { var: shell } }],
              layout: { mode: "column", gap: 0, padding: inset(bezel), align: "top-left" },
            },
            children: [screen(name, content, 0)],
          },
        ],
      },
      {
        type: "shape",
        name: `${name} base`,
        props: {
          geometry: { kind: "rect" },
          box: sized(0, base),
          sizing: { w: "fill", h: "fixed" },
          radius: [0, 0, radius, radius],
          fills: [{ kind: "solid", color: { var: keyboard } }],
        },
      },
    ],
  }
}

function phone(name: string, settings: Settings, content: readonly Child[]): TemplateNode {
  const { shell, bezel, corner, glass } = settings
  return {
    type: "frame",
    name,
    props: {
      sizing: fill,
      radius: [corner, corner, 0, 0],
      clip: true,
      fills: [{ kind: "solid", color: { var: shell } }],
      layout: { mode: "column", gap: 0, padding: { t: bezel, r: bezel, b: 0, l: bezel }, align: "top-left" },
    },
    children: [screen(name, content, [glass, glass, 0, 0])],
  }
}

function bare(name: string, settings: Settings, content: readonly Child[]): TemplateNode {
  const { radius, weight } = settings
  return {
    type: "frame",
    name,
    props: {
      sizing: fill,
      radius,
      clip: true,
      ...edged(settings),
      layout: { mode: "column", gap: 0, padding: inset(weight), align: "top-left" },
    },
    children: [screen(name, content, 0)],
  }
}

const drawings = { browser, laptop, phone, none: bare } as const

export const deviceFrame = definePart({
  name: "device-frame",
  group: "container",
  tier: "simple",
  props: { name: text("Device"), device: choice(devices, "browser"), emphasis },
  variants: devices,
  settings: {
    radius: "{part.device-frame.radius}",
    weight: "{part.device-frame.weight}",
    outline: "{part.device-frame.outline}",
    chrome: "background2" as ColorVar,
    shell: "text" as ColorVar,
    keyboard: "text2" as ColorVar,
    bar: "{part.device-frame.bar}",
    dot: "{part.device-frame.dot}",
    gap: "{part.device-frame.gap}",
    inset: "{part.device-frame.inset}",
    address: "{part.device-frame.address}",
    pill: "{part.device-frame.pill}",
    bezel: "{part.device-frame.bezel}",
    base: "{part.device-frame.base}",
    overhang: "{part.device-frame.overhang}",
    corner: "{part.device-frame.corner}",
    glass: "{part.device-frame.glass}",
  },
  build: ({ name, device }, settings, content) => drawings[device](name, settings, content),
})
