const box = (w, h) => ({ x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" }
const sides = (t, r = t, b = t, l = r) => ({ t, r, b, l })

const carrierSizes = [
  [352, 264],
  [464, 348],
  [576, 432],
]

const harbourSizes = [
  [352, 432],
  [464, 432],
  [576, 432],
]

function mask(kit, name, picture, w, h, children) {
  return kit.part(
    "picture-mask",
    { name, picture, treatment: "backdrop", fit: "fill" },
    {
      box: box(w, h),
      sizing: fixed,
      clip: true,
      ...(children
        ? {
            layout: { mode: "column", gap: 0, padding: sides(16), align: "bottom-left" },
            children,
          }
        : {}),
    },
  )
}

function caption(kit, width) {
  return [
    kit.part(
      "card",
      { name: "Caption" },
      {
        box: box(width - 32, 0),
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: 4, padding: sides(8, 12), align: "top-left" },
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
    ...carrierSizes.map(([w, h], column) => ({
      column,
      props: { emphasis: "default" },
      node: mask(kit, "Carrier", carrier, w, h),
    })),
    ...harbourSizes.map(([w, h], column) => ({
      column,
      hard: "Long text",
      props: { emphasis: "default" },
      node: mask(kit, "Harbour", harbour, w, h, caption(kit, w)),
    })),
  ]
}
