import { type Node, propOf, type Variables } from "@airdesign/doom"

export function roomOfLayer(node: Node | undefined): { readonly w?: number; readonly h?: number } {
  const box = propOf(node, "box")
  if (box === undefined) return {}
  return propOf(node, "sizing")?.h === "hug" ? { w: box.w } : { w: box.w, h: box.h }
}

export function limitOf(fills: unknown, variables: Variables) {
  const [w, h, name] =
    fills === "slide"
      ? ["layout.slide.w", "layout.slide.h", "the slide"]
      : ["layout.region.body.w", "layout.region.body.h", "a slide's body"]
  return { w: Number(variables[w]), h: Number(variables[h]), name }
}
