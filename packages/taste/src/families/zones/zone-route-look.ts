import { type Child, drawBlock } from "../../tree/index.js"

const failedInk = 0.72
const litWeight = 5

export function routeLook(line: Child, lit: boolean, failed = false): Child {
  if (line.type !== "shape" || !("props" in line) || line.props === undefined) return line
  const { text, stroke, strokes } = line.props
  const ink = lit ? "accent1" : "text2"
  const spans =
    typeof text === "object"
      ? (() => {
          const split = text.chars.indexOf("\n")
          const first = split < 0 ? text.chars.length : split
          return [
            { end: first, bold: lit, color: { var: ink } },
            ...(split < 0 ? [] : [{ end: text.chars.length, color: { var: "text2" } }]),
          ]
        })()
      : undefined
  return drawBlock({
    ...line,
    props: {
      ...line.props,
      ...(Array.isArray(strokes)
        ? {
            strokes: strokes.map((paint) => ({
              ...paint,
              color: { var: ink },
              ...(failed ? { opacity: failedInk } : {}),
            })),
          }
        : {}),
      ...(lit && typeof stroke === "object" ? { stroke: { ...stroke, weight: litWeight } } : {}),
      ...(failed && typeof stroke === "object" ? { stroke: { ...stroke, dash: "dash" } } : {}),
      ...(typeof text === "object" && spans !== undefined ? { text: { ...text, spans } } : {}),
    },
  } as Parameters<typeof drawBlock>[0])
}
