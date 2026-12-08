import type { Variables } from "@airdesign/doom"

export function limitOf(fills: unknown, variables: Variables) {
  const [w, h, name] =
    fills === "slide"
      ? ["layout.slide.w", "layout.slide.h", "the slide"]
      : ["layout.region.body.w", "layout.region.body.h", "a slide's body"]
  return { w: Number(variables[w]), h: Number(variables[h]), name }
}
