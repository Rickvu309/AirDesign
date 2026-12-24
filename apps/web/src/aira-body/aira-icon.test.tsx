import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { AiraIcon } from "./aira-icon"

it("gives Aira pink hands, and hands in the icon's own colour when asked for one colour", () => {
  expect(renderToStaticMarkup(<AiraIcon size={15} />)).toContain("text-aira-hands")
  expect(renderToStaticMarkup(<AiraIcon size={15} oneColour />)).not.toContain("text-aira-hands")
})

it("draws thumbs only where there is room for them", () => {
  const strokes = (size: number) => renderToStaticMarkup(<AiraIcon size={size} />).split("<path").length - 1
  expect(strokes(16)).toBe(3)
  expect(strokes(40)).toBe(6)
})
