import * as doom from "@airdesign/doom"

const outlineChars = 120

export function slideTitle(fold: doom.Doom, slide: doom.Node): string {
  const titled = doom
    .descendantsOf(fold, slide.id)
    .find((node) => doom.propOf(node, "role") === "title" && doom.propOf(node, "text") !== undefined)
  const chars = doom.propOf(titled, "text")?.chars ?? doom.propOf(slide, "name") ?? ""
  return [...chars.replace(/\s+/g, " ").trim()].slice(0, outlineChars).join("")
}
