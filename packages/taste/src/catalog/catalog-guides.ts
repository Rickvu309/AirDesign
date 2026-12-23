import type { definitions } from "./block-list.js"
import { offeredBlocks } from "./offered-blocks.js"
import { type Family, families } from "../families/kit/index.js"
import { type Need, needs } from "../variables/index.js"

const isNeed = (name: string): name is Need => Object.hasOwn(needs, name)
const isFamily = (name: string): name is Family => Object.hasOwn(families, name)
const countOf = (count: number) => `${String(count)} ${count === 1 ? "block" : "blocks"}`

function blockEntry({ name, layout, purpose }: (typeof definitions)[number]): string {
  return `- \`${name}\` (${layout}). ${purpose}`
}

function listing(title: string, description: string, entries: readonly string[]) {
  return {
    description,
    markdown: [
      `# ${title}`,
      "",
      description,
      "",
      'Read a block\'s properties with `airdesign_read_skill({ name: "kit/<block>" })`, then place it with `insert({ kind: "block", block, parent, box?, ...props })`.',
      "",
      ...(entries.length === 0 ? ["No blocks yet."] : entries),
    ].join("\n"),
  }
}

export function needGuide(name: string) {
  if (!isNeed(name)) return undefined
  const held = offeredBlocks().filter((definition) => definition.need === name)
  const counts = new Map<Family, number>()
  for (const { family } of held) {
    if (family !== undefined) counts.set(family, (counts.get(family) ?? 0) + 1)
  }
  const links = [...counts].map(
    ([family, count]) => `- ${families[family].title} (${countOf(count)}). Read \`kit/${family}\`.`,
  )
  const entries = held.filter(({ family }) => family === undefined).map(blockEntry)
  return listing(name[0]!.toUpperCase() + name.slice(1), needs[name], [...links, ...entries])
}

export function familyGuide(name: string) {
  if (!isFamily(name)) return undefined
  const { title, description } = families[name]
  const entries = offeredBlocks()
    .filter(({ family }) => family === name)
    .map(blockEntry)
  return listing(title, description, entries)
}

export function needMap(): string {
  return Object.entries(needs)
    .map(([need, when]) => {
      const count = offeredBlocks().filter((definition) => definition.need === need).length
      return `- \`kit/${need}\` (${countOf(count)}). ${when}`
    })
    .join("\n")
}
