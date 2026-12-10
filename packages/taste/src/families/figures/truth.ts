import { quote } from "../../tree/index.js"
import type { Axis, Core, Work } from "./contact.js"
import { figureFacts as f } from "./facts.js"
import { partNouns } from "./nouns.js"
import { type Found, type Sizes, amount, moveWords } from "./rest.js"
import type { Scene } from "./scene.js"

const axes = [0, 1, 2] as const

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .match(/\p{L}+|:/gu) ?? []

const determiners = new Set("the a an its their his her our your my".split(" "))

function nounOf(word: string): string | undefined {
  if (word === "teeth") return "tooth"
  return [word, word.replace(/es$/, ""), word.replace(/s$/, "")].find((each) => partNouns.has(each))
}

const splits = (word: string) =>
  Array.from({ length: word.length - 1 }, (_, cut) => [word.slice(0, cut + 1), word.slice(cut + 1)]).flatMap(
    ([head, tail]) => (partNouns.has(head!) && nounOf(tail!) !== undefined ? [head!, nounOf(tail!)!] : []),
  )

function nounsIn(text: string): readonly string[] {
  const words = wordsOf(text)
  const noun = (at: number) => (at < words.length ? nounOf(words[at]!) : undefined)
  const pair = (at: number) => (at + 1 < words.length ? nounOf(`${words[at]!}${words[at + 1]!}`) : undefined)
  return words.flatMap((word, at) => {
    const whole = noun(at)
    const joined = pair(at)
    const next = words[at + 1]
    const modifier = noun(at + 1) !== undefined || next === ":" || (whole !== word && determiners.has(next ?? ""))
    return [
      ...(whole === undefined || modifier ? [] : [whole, ...splits(word)]),
      ...(joined === undefined || noun(at + 2) !== undefined ? [] : [joined]),
    ]
  })
}

const titleNouns = (title: string) => new Set(nounsIn(title))

const listed = (items: readonly string[]) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)!}`

const capital = (word: string) => `${word[0]!.toUpperCase()}${word.slice(1)}`

export function titleProblems(scene: Scene, title: string): readonly Found[] {
  const named = new Set([
    ...scene.parts.flatMap((part) => [...nounsIn(part.name), part.kind]),
    ...scene.pins.flatMap(({ label }) => nounsIn(label.split(/[:,;(]/)[0]!).slice(0, 1)),
  ])
  const missing = [...titleNouns(title)].filter((noun) => !named.has(noun))
  if (missing.length === 0) return []
  const one = missing.length === 1
  return [
    {
      code: "figure-title-part",
      says: `The title names ${listed(missing.map((noun) => `the ${noun}`))}, but no part or label is named for ${one ? "it" : "them"}, so the reader cannot find ${one ? "it" : "them"}. Draw ${one ? "it" : "each"} from its real parts and name one ${listed(missing.map((noun) => `${quote(capital(noun))}`))}, or reword the title to name only parts the figure shows. Never give the name to a part that is something else.`,
    },
  ]
}

const gaps = (a: Core, b: Core) =>
  axes.map((at) => {
    const [low, high] = [b.bounds[at][0] - a.bounds[at][1], a.bounds[at][0] - b.bounds[at][1]]
    return low > 0 ? low : high > 0 ? -high : 0
  })

function closing(scene: Scene, mover: Core, other: Core, sizes: Sizes) {
  const apart = gaps(mover, other)
  const axis = axes.reduce((best, at) => (Math.abs(apart[at]!) > Math.abs(apart[best]!) ? at : best), 0 as Axis)
  const by = amount(Math.abs(apart[axis]!), sizes, "up")
  return { by, move: moveWords(scene, [mover.name], axis, apart[axis]! > 0 ? 1 : -1, by) }
}

const inBlock =
  " Change it in the figure block's parts with update({ target: figure, props }): nudging a drawn layer detaches the figure, silences its checks and moves no part."

const width = (core: Core, axis: Axis) => core.bounds[axis][1] - core.bounds[axis][0]

function hanging(scene: Scene, cores: readonly Core[], links: Links, sizes: Sizes, tally: Work): readonly Found[] {
  const { touch } = sizes
  const floor = Math.min(...cores.map(({ bounds }) => bounds[2][0]))
  const found: Found[] = []
  const kinds = new Map(scene.parts.map((part) => [part.name, part.kind]))
  cores.forEach((load, at) => {
    tally.work += links[at]!.length + 1
    if (
      load.bounds[2][0] <= floor + touch ||
      links[at]!.some((next) => cores[next]!.bounds[2][0] < load.bounds[2][0] - touch)
    )
      return
    const tops = links[at]!.filter((next) => Math.abs(cores[next]!.bounds[2][0] - load.bounds[2][1]) <= touch)
    const hangers = tops.filter((next) => {
      const rope = cores[next]!
      return width(rope, 2) >= f.slender * Math.max(width(rope, 0), width(rope, 1))
    })
    const held = (index: number) => {
      const top = cores[index]!.bounds[2][1]
      tally.work += links[index]!.length
      return links[index]!.some(
        (next) => next !== at && cores[next]!.bounds[2][1] >= top - touch && cores[next]!.bounds[2][0] <= top + touch,
      )
    }
    if (hangers.length === 0 || tops.some(held)) return
    tally.work += cores.length
    const below = cores.some(
      (other, index) =>
        index !== at &&
        other.bounds[2][1] <= load.bounds[2][0] + touch &&
        [0, 1].every(
          (axis) => other.bounds[axis]![0] < load.bounds[axis]![1] && load.bounds[axis]![0] < other.bounds[axis]![1],
        ),
    )
    if (!below) return
    for (const index of hangers) {
      const rope = cores[index]!
      const top = rope.bounds[2][1]
      tally.work += cores.length
      const near = cores
        .filter(
          (other, each) =>
            each !== at && each !== index && other.bounds[2][0] <= top + touch && other.bounds[2][1] >= top - touch,
        )
        .map((other) => ({ other, gap: Math.hypot(...gaps(rope, other)) }))
        .filter(({ gap }) => gap > touch && gap <= sizes.near)
        .toSorted((p, q) => p.gap - q.gap)[0]
      const head = `${quote(load.name)} hangs from ${quote(rope.name)}, but nothing holds the top of ${quote(rope.name)}, so ${quote(load.name)} hangs from nothing.`
      const fix =
        near === undefined || kinds.get(rope.name) === "pipe"
          ? ` Run ${quote(rope.name)} up until its top meets the part that carries it, such as a sheave, a beam or a hook, or rest ${quote(load.name)} on a part below it.`
          : (({ by, move }) =>
              ` It stops ${by} short of ${quote(near.other.name)}. ${move}, so it meets ${quote(near.other.name)}.`)(
              closing(scene, rope, near.other, sizes),
            )
      found.push({ code: "figure-hanging", says: `${head}${fix}${inBlock}` })
    }
  })
  return found.slice(0, f.listed)
}

type Links = readonly (readonly number[])[]

const places = new Set(
  "left right front back top bottom inner outer upper lower near far middle centre center low high end".split(" "),
)

function between(a: Core, b: Core, joint: Core, { touch }: Sizes) {
  return axes.every((axis) => {
    const [low, high] = [
      Math.max(a.bounds[axis][0], b.bounds[axis][0]),
      Math.min(a.bounds[axis][1], b.bounds[axis][1]),
    ].toSorted((p, q) => p - q)
    return joint.bounds[axis][0] <= high! + touch && joint.bounds[axis][1] >= low! - touch
  })
}

function nearMisses(
  scene: Scene,
  cores: readonly Core[],
  links: Links,
  sizes: Sizes,
  title: string,
  tally: Work,
): readonly Found[] {
  const nouns = titleNouns(title)
  if (nouns.size < 2) return []
  const named = cores.flatMap((core, at) => {
    if (core.round === true) return []
    const words = wordsOf(core.name).filter((word) => !places.has(word))
    const [last, before] = [words.at(-1), words.at(-2)]
    const heads =
      last === undefined ? [] : [nounOf(last), before === undefined ? undefined : nounOf(`${before}${last}`)]
    const mine = heads.filter((noun): noun is string => noun !== undefined && nouns.has(noun))
    return mine.length === 0 ? [] : [{ at, mine }]
  })
  const found: Found[] = []
  named.forEach((first, index) => {
    for (const second of named.slice(index + 1)) {
      tally.work += 1
      if (found.length >= f.listed || links[first.at]!.includes(second.at)) continue
      if (!first.mine.some((noun) => second.mine.some((other) => other !== noun))) continue
      const [a, b] = [cores[first.at]!, cores[second.at]!]
      const gap = Math.hypot(...gaps(a, b))
      if (gap <= sizes.touch || gap > sizes.near) continue
      tally.work += links[first.at]!.length
      if (links[first.at]!.some((joint) => links[second.at]!.includes(joint) && between(a, b, cores[joint]!, sizes)))
        continue
      const volume = (core: Core) => width(core, 0) * width(core, 1) * width(core, 2)
      const [mover, other] = volume(a) <= volume(b) ? [a, b] : [b, a]
      const { by, move } = closing(scene, mover, other, sizes)
      found.push({
        code: "figure-near-miss",
        says: `${quote(mover.name)} stops ${by} short of ${quote(other.name)}, yet the title says they work together. ${move}, so they touch.${inBlock}`,
      })
    }
  })
  return found
}

export function truthProblems(
  scene: Scene,
  cores: readonly Core[],
  links: Links,
  sizes: Sizes,
  title: string,
  tally: Work,
): readonly Found[] {
  return [...hanging(scene, cores, links, sizes, tally), ...nearMisses(scene, cores, links, sizes, title, tally)]
}
