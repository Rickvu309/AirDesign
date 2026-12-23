import type { Theme, Variables } from "@airdesign/doom"
import type { Kit } from "../parts/index.js"
import { drawIt, isOffered } from "./block-renames.js"
import { guideVariantMinimums, resolvedMinimum } from "./block-minimums.js"
import type { definitions } from "./block-list.js"
import { fixedFacts } from "../tree/index.js"

type Definition = (typeof definitions)[number]

function defaultOf(value: unknown) {
  const said = JSON.stringify(value)
  if (said.length <= fixedFacts.guideDefaultChars || !Array.isArray(value) || value.length < 2) return `\`${said}\``
  return `a sample of ${String(value.length)} items; the first is \`${JSON.stringify(value[0])}\``
}

export function guideOf(
  definition: Definition,
  variables: Variables,
  kitFor: (definition: Definition, using?: { readonly theme: Theme; readonly variables: Variables }) => Kit,
) {
  const { name } = definition
  const kit = kitFor(definition)
  const { frame } = definition.build({}, kit)
  const { box: rawBox, sizing: rawSizing } = frame.props ?? {}
  const box = typeof rawBox === "object" ? rawBox : undefined
  const sizing = typeof rawSizing === "object" ? rawSizing : undefined
  const measure = (value: number | string | undefined) =>
    typeof value === "string" ? `\`${value.slice(1, -1)}\`` : `${String(value ?? 0)} px`
  const { w: least, h: lowest } = resolvedMinimum(definition.minimumOf(definition.forms.at(-1)!, kit), variables)
  const minimum = `Width ${String(least)} px${lowest === undefined ? "" : `, height ${String(lowest)} px`}.`
  const width = sizing?.w === "hug" ? "fits the content" : measure(box?.w)
  const height = sizing?.h === "hug" ? "fits the content" : measure(box?.h)
  const properties = Object.entries(definition.props).map(
    ([key, { type, default: value }]) => `- \`${key}\` (${type}). Default ${defaultOf(value)}.`,
  )
  const variants = definition.variants.length === 0 ? [] : ["", `Variants: ${definition.variants.join(", ")}.`]
  const guidance = definition.guidance === undefined ? [] : ["", definition.guidance]
  const fit =
    definition.family === "architecture-diagrams"
      ? [
          "",
          "## Fit",
          "",
          ...("links" in definition.props
            ? [
                '- Give each link\'s `says` 2 to 4 words, verb first, such as "Writes orders"; one word is refused. Keep `says` to 12 characters or fewer and `over` to one word of 7 characters or fewer, such as SQL, S3 or gRPC. Lanes between columns are narrow, and a refusal names the characters its lane holds.',
              ]
            : []),
          "- Keep part names to 3 words and `does` to 5 words. Each wrapped line makes a card taller, and a block taller than the slide body is refused with the cheapest cut that fits. A block at its maximum count has no spare height: leave `title` empty, keep any `runtime` or subtitle line short, and drop icons you do not need.",
          ...(!definition.fitNotes?.some((note) => note.startsWith("List parts")) &&
          "elements" in definition.props &&
          definition.props.elements.type.includes("layer")
            ? ['- Name every layer differently from every part: a part "Edge" in a layer "Edge" is refused.']
            : []),
          ...(definition.fitNotes ?? []).map((note) => `- ${note}`),
        ]
      : []
  return {
    description: definition.purpose,
    markdown: [
      `# ${name}`,
      "",
      ...(isOffered(name)
        ? []
        : [
            `For a block already in a deck. Change its data with \`update({ target, props })\`. New diagram? ${drawIt}`,
            "",
          ]),
      `${definition.purpose} Layout: ${definition.layout}.`,
      ...guidance,
      "",
      `Minimum box. ${minimum}`,
      `Default box. Width ${width}, height ${height}.`,
      ...fit,
      "",
      "## Properties",
      "",
      ...properties,
      ...variants,
      ...guideVariantMinimums(definition, (theme, variables) => kitFor(definition, { theme, variables })),
    ].join("\n"),
  }
}
