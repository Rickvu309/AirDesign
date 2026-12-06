const box = (w, h) => ({ x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" }
const fill = { w: "fill", h: "fill" }
const sides = (t, r = t, b = t, l = r) => ({ t, r, b, l })
const unit = { kind: "linear", min: 0, max: 1 }

const sampleShape = 1344 / 867
const devices = [
  { device: "browser", w: 376, chrome: (screen) => screen + 48 + 2, screen: (w) => w - 2 },
  { device: "laptop", w: 424, chrome: (screen) => screen + 32 + 24, screen: (w) => w - 96 - 32 },
  { device: "phone", w: 316, h: 440 },
  { device: "none", w: 376, chrome: (screen) => screen + 2, screen: (w) => w - 2 },
]

const cases = [
  { picture: "home", phone: "recents" },
  { hard: "Number text", picture: "agent", callout: "1,248.75", phone: "figure" },
]

function phoneScreen(kit, kind) {
  const children =
    kind === "figure"
      ? [
          kit.part("label", { name: "Figure label", text: "Freight revenue, $M", size: "small" }),
          kit.part("big-number", { name: "Figure", text: "1,248.75", size: "small" }),
          kit.part("caption", { name: "Figure note", text: "Europe, FY26", size: "compact" }),
        ]
      : [
          kit.part("label", { name: "Recents", text: "Recents", size: "small", emphasis: "emphasised" }),
          ...["Terminal visit", "Hiring plan 2027", "Board update, Q3"].map((text, at) =>
            kit.part(
              "rule",
              { name: `Deck ${at + 1}`, treatment: "table-divider" },
              {
                sizing: { w: "fill", h: "hug" },
                layout: { mode: "column", gap: 2, padding: sides(0, 0, 10), align: "top-left" },
                children: [
                  kit.part("label", { name: `Deck ${at + 1} title`, text, size: "caption" }),
                  kit.part("caption", { name: `Deck ${at + 1} note`, text: "Edited just now", size: "compact" }),
                ],
              },
            ),
          ),
        ]
  return kit.part(
    "card",
    { name: "Phone app" },
    { sizing: fill, layout: { mode: "column", gap: 12, padding: sides(20, 16), align: "top-left" }, children },
  )
}

function screen(kit, picture, callout) {
  return {
    type: "frame",
    name: "Screen",
    props: { sizing: fill, layout: { mode: "plot", x: unit, y: unit, padding: sides(0) } },
    children: [
      kit.part("picture-mask", { name: "Screen picture", picture }, { plot: { x: [0, 1], y: [0, 1] } }),
      ...(callout
        ? [
            kit.part(
              "callout",
              { name: "Callout", text: callout, x: 0.405, y: 0.47, emphasis: "emphasised" },
              { plot: { x: [0, 1], y: [0, 1] } },
            ),
          ]
        : []),
    ],
  }
}

export function deviceFrameSpecimens(kit, { sampleOf }) {
  const pictures = {
    home: sampleOf("device-showcase").screens[0].picture,
    agent: sampleOf("screenshot").picture,
  }
  return cases.flatMap(({ hard, picture, callout, phone }) =>
    devices.map(({ device, w, h, chrome, screen: inner }, column) => {
      const props = { name: "Device", device }
      const height = h ?? chrome(Math.round(inner(w) / sampleShape))
      const content = device === "phone" ? phoneScreen(kit, phone) : screen(kit, pictures[picture], callout)
      const node = kit.part("device-frame", props, { box: box(w, height), sizing: fixed, children: [content] })
      return { hard, column, props, node }
    }),
  )
}
