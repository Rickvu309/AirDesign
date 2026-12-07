const box = (w, h) => ({ x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" }
const sides = (t, r = t, b = t, l = r) => ({ t, r, b, l })

const widths = [384, 492, 604]
const photoHeight = 416

function mask(kit, name, picture, width, children) {
  return kit.part(
    "picture-mask",
    { name, picture, treatment: "backdrop", fit: "fill" },
    {
      box: box(width, photoHeight),
      sizing: fixed,
      clip: true,
      ...(children
        ? {
            layout: { mode: "column", gap: 0, padding: sides(0, 0, 28), align: "bottom-center" },
            children,
          }
        : {}),
    },
  )
}

function caption(kit) {
  return [
    kit.part(
      "card",
      { name: "Caption" },
      {
        box: box(324, 0),
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: 6, padding: sides(14, 18), align: "top-left" },
        children: [
          kit.part("kicker", { name: "Kicker", text: "Hamburg terminal visit", emphasis: "emphasised" }),
          kit.part("header", {
            name: "Headline",
            text: "Altenwerder works through the night",
            size: "smaller",
          }),
        ],
      },
    ),
  ]
}

export function pictureMaskSpecimens(kit, { sampleOf }) {
  const carrier = sampleOf("number-with-picture").picture
  const harbour = sampleOf("hero-picture").picture
  return [
    ...widths.map((width, column) => ({
      column,
      props: { emphasis: "default" },
      node: mask(kit, "Carrier", carrier, width),
    })),
    ...widths.map((width, column) => ({
      column,
      hard: "Long text",
      props: { emphasis: "default" },
      node: mask(kit, "Harbour", harbour, width, caption(kit)),
    })),
  ]
}
