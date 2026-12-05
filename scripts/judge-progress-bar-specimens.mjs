const sizes = [
  { size: "thin", width: 256, height: "{part.progress-bar.height.thin}" },
  { size: "small", width: 352, height: "{part.progress-bar.height.small}" },
  { size: "regular", width: 504, height: "{part.progress-bar.height}" },
]

const cases = [
  { emphasis: "default", share: 0.42, label: "42%" },
  { emphasis: "emphasised", share: 0.72, label: "72%" },
  { emphasis: "muted", share: 1, label: "100%" },
  { hard: "Long text", share: 0.58, label: "58% · Supplier audits across all regions" },
  { hard: "Empty text", share: 0, label: "" },
  { hard: "Number text", share: 0.9825, label: "98.25%" },
]

export function progressBarSpecimens(kit) {
  const box = (y, w, h) => ({ x: 0, y, w, h, rotation: 0, flipH: false, flipV: false })
  const fixed = { w: "fixed", h: "fixed" }
  return cases.flatMap(({ hard, emphasis = "default", share, label }) =>
    sizes.map(({ size, width, height }, column) => {
      const thickness = kit.number(height)
      const props = { emphasis, size, share }
      const empty = label === ""
      return {
        hard,
        props,
        column,
        empty,
        node: {
          type: "frame",
          name: "Progress toward target",
          props: { box: box(0, width, 104), sizing: fixed },
          children: [
            ...(empty
              ? []
              : [
                  kit.part(
                    "label",
                    { name: "Share of target", text: label, size: "caption", emphasis },
                    { absolute: true, box: box(0, width, 0), sizing: { w: "fixed", h: "hug" } },
                  ),
                ]),
            kit.part("progress-bar", props, {
              absolute: true,
              box: box(76 - thickness / 2, width, thickness),
              sizing: fixed,
            }),
          ],
        },
      }
    }),
  )
}
