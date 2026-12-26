import { guide } from "@airdesign/taste"
import { expect, it } from "vitest"

import type { PhotoSplit } from "./deck-host.js"
import screens from "./testing/film-example-screens.json" with { type: "json" }
import { openFilm } from "./testing/open-film.js"
import { photoStandIn } from "./testing/photo-stand-in.js"

const scripts = ["film-examples", "film-scripts"].flatMap((name) =>
  [...guide(name, "motion")!.markdown.matchAll(/^```js\n([\s\S]*?)^```/gm)].map(([, script]) => script!),
)

it.each([
  ["umfell", 0, [1920, 1080]],
  ["dividl", 2, [1920, 1080]],
  ["starwhen", 4, [1080, 1920]],
] as const)("builds the film %s from the two scripts its guide shows", async (name, first, [w, h]) => {
  const read = screens[name].map((screen) => ({ ok: true, ...screen })) as unknown as PhotoSplit[]
  const { landed } = await openFilm({ photo: { ...photoStandIn(), split: async () => read.shift()! } }, [w, h])
  await landed(
    read.map((_, at) => `insert({ kind: "photo", image: "brand:${["figma", "stripe"][at]!}.com" })`).join("\n"),
  )
  await landed(scripts[first]!)
  expect(read).toEqual([])
  const { result } = await landed(`${scripts[first + 1]!}\nget()`)
  expect(result.problems).toEqual([])
  expect(result.shots).toHaveLength(1)
})

it("shows two scripts for each of its three films", () => expect(scripts).toHaveLength(6))
