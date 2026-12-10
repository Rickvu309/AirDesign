import { quote } from "../../tree/index.js"
import type { Core, Work } from "./contact.js"
import { figureFacts as f } from "./facts.js"
import { type Found, type Sizes, quoted } from "./rest.js"
import type { Scene } from "./scene.js"

type Links = readonly (readonly number[])[]

const inBlock =
  " with update({ target: figure, props }); nudging a drawn layer detaches the figure and silences its checks."

const wordsIn = (text: string) => text.toLowerCase().match(/\p{L}{3,}/gu) ?? []

const area = ({ bounds }: Core) => (bounds[0][1] - bounds[0][0]) * (bounds[1][1] - bounds[1][0])

export function standProblems(
  scene: Scene,
  cores: readonly Core[],
  links: Links,
  sizes: Sizes,
  tally: Work,
  title: string,
): readonly Found[] {
  const { touch } = sizes
  const tones = new Map(scene.parts.map((part) => [part.name, part.tone]))
  const kept = new Set([...scene.pins.map(({ on }) => on), ...scene.arrows.map(({ on }) => on)])
  const told = new Set(wordsIn(title))
  const said = (name: string) => wordsIn(name).some((word) => told.has(word) || told.has(`${word}s`))
  const plain = (at: number) => tones.get(cores[at]!.name) === "base" && !kept.has(cores[at]!.name)
  const floor = Math.min(...cores.map(({ bounds }) => bounds[2][0]))
  const widest = Math.max(...cores.map(area))
  const found: Found[] = []
  cores.forEach((core, at) => {
    tally.work += links[at]!.length + 1
    if (!plain(at) || said(core.name) || area(core) < widest * f.standPlan) return
    const [low, high] = core.bounds[2]
    const below = links[at]!.filter((next) => cores[next]!.bounds[2][1] <= low + touch)
    const above = links[at]!.filter((next) => cores[next]!.bounds[2][0] >= high - touch)
    if (below.length + above.length !== links[at]!.length) return
    if (!(low <= floor + touch || below.every((next) => plain(next) && cores[next]!.bounds[2][0] <= floor + touch)))
      return
    if (above.filter((next) => !plain(next)).length < 2) return
    tally.work += cores.length
    if (cores.some((other, next) => !plain(next) && next !== at && other.bounds[2][0] < high - touch)) return
    const helpers = [at]
    for (const here of helpers)
      for (const next of links[here]!) {
        tally.work += 1
        if (!helpers.includes(next) && plain(next) && links[next]!.every(plain)) helpers.push(next)
      }
    const names = [...new Set(helpers.map((next) => cores[next]!.name))]
    const gone = new Set(names)
    const details = scene.parts.flatMap((part) => ("on" in part && gone.has(part.on) ? [part.name] : []))
    const all = [...names, ...details]
    const one = all.length === 1
    found.push({
      code: "figure-stand",
      says: `${quote(core.name)} only holds the machine up, so the figure reads as a lab rig, not the machine a textbook draws. Remove ${quoted(all)} from the figure block's parts${inBlock} The parts on ${one ? "it" : "them"} then stand on the ground.`,
    })
  })
  return found.slice(0, 1)
}

export function outsideProblems(scene: Scene): readonly Found[] {
  const lit = scene.parts.find((part) => part.tone === "lit")
  if (scene.arrows.length === 0 || lit === undefined || lit.kind === "pipe") return []
  if (scene.arrows.some(({ on, motion, way }) => on === lit.name || (motion !== "through" && way.axis !== "along")))
    return []
  return [
    {
      code: "figure-arrows-outside",
      says: `Every arrow shows what flows in or out, so the reader does not see the work inside. Add an arrow on ${quote(lit.name)}, the part the slide is about: move or turn it, or through for what passes through it. If a part covers it, give that part the tone ghost. Change the figure block's parts${inBlock}`,
    },
  ]
}
