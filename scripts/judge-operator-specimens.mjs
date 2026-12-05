export function operatorSpecimens(kit) {
  const padding = { t: 0, r: 0, b: 0, l: 0 }
  const cases = [
    { left: "Stores", sign: "×", right: "Visits per store" },
    { left: "Savings less costs", sign: "=", right: "Net benefit", emphasis: "emphasised" },
    { left: "Benefits", sign: "−", right: "Costs", emphasis: "muted" },
    { left: "Support from our own team", sign: "vs", right: "Support from an outside vendor", hard: "Long text" },
    { left: "1,200", sign: "÷", right: "30", hard: "Empty text" },
    { left: "1,248.75", sign: "+", right: "325.25", hard: "Number text" },
  ]
  const operand = (name, text, align, col) =>
    kit.part(
      "label",
      { name, text, size: "small", align, alignV: "center", figures: "tabular" },
      { cell: { row: 0, col }, sizing: { w: "fill", h: "fill" } },
    )
  return cases.map(({ left, sign, right, emphasis = "default", hard }) => {
    const props = { sign, emphasis }
    return {
      props,
      hard,
      empty: hard === "Empty text",
      node: {
        type: "frame",
        name: "Operator and operands",
        props: {
          box: { x: 0, y: 0, w: 480, h: 104, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fixed", h: "fixed" },
          layout: {
            mode: "grid",
            columns: [{ fr: 1 }, "hug", { fr: 1 }],
            rows: [{ fr: 1 }],
            gap: 12,
            padding,
          },
        },
        children: [
          operand("Left operand", left, "right", 0),
          {
            type: "frame",
            name: "Operator track",
            props: {
              cell: { row: 0, col: 1 },
              sizing: { w: "hug", h: "fill" },
              layout: { mode: "column", gap: 0, padding, align: "center-center" },
            },
            children: [kit.part("operator", props)],
          },
          operand("Right operand", right, "left", 2),
        ],
      },
    }
  })
}
