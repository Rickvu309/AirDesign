import { deckProduct, type Product, products } from "@airdesign/doom"
import { guide, guides, offeredStyles, quote, styleText } from "@airdesign/taste"

import { answered, refused, type Answer } from "./answer.js"
import type { DeckHost } from "./deck-host.js"
import {
  adminGuide,
  bundledGuides,
  bundledNote,
  bundledPages,
  filmFirst,
  filmIndexNote,
  openFileNotes,
} from "./instructions.js"
import { offeredStyle, retiredNote } from "./style-choice.js"

function readOptionalName(
  raw: unknown,
  form: string,
): { readonly ok: true; readonly name: string | undefined } | { readonly ok: false; readonly result: Answer } {
  if (raw === undefined) return { ok: true, name: undefined }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, result: refused("field") }
  }
  const body = raw as Record<string, unknown>
  for (const key of Object.keys(body)) {
    if (key !== "name") {
      return { ok: false, result: refused("field", { field: key, fault: "unknown", form: "Optional name." }) }
    }
  }
  if (body.name === undefined) return { ok: true, name: undefined }
  if (typeof body.name !== "string") {
    return { ok: false, result: refused("field", { field: "name", fault: "form", form }) }
  }
  return { ok: true, name: body.name }
}

const nameIn = (raw: string): string => {
  const trimmed = raw.trim()
  return trimmed.endsWith(".md") ? trimmed.slice(0, -3) : trimmed
}

function skillIndex(product: Product) {
  const entries = guides(product)
    .filter((each) => each.listed)
    .map(({ name, description }) => ({ name, when: description }))
  const markdown = [
    "# AirDesign skills",
    "",
    "Call `airdesign_read_skill` with a skill name to read its guide. Start with `air-mode`; it sends you to a playbook and to the indexes that lead to every other guide.",
    "",
    ...entries.map((entry) => `- \`${entry.name}\`: ${entry.when}`),
  ].join("\n")
  return { markdown, skills: entries }
}

const usedInFilms = "photo"

const bundles = (product: Product, name: string) => (bundledGuides[product] as readonly string[]).includes(name)

function productIn(name: string): readonly [string, Product] {
  const said = products.find((product) => name.startsWith(`${product}/`))
  if (said !== undefined) return [name.slice(said.length + 1), said]
  return [name, products.find((product) => guide(name, product) !== undefined) ?? products[0]]
}

export function readSkillTool(raw: unknown, guided: boolean, admin = false): Answer {
  const parsed = readOptionalName(raw, "A skill name from the index.")
  if (!parsed.ok) return parsed.result
  if (parsed.name === undefined) {
    const index = skillIndex(products[0])
    return answered("Call airdesign_read_skill with a skill name to read its guide.", {
      ok: true,
      skills: index.skills,
      text: index.markdown,
    })
  }
  const [name, product] = productIn(nameIn(parsed.name))
  const found = name === adminGuide && !admin ? undefined : guide(name, product)
  if (found === undefined) {
    const available = guides(product)
      .map((entry) => entry.name)
      .filter((each) => each !== adminGuide)
    const note = `No skill named ${quote(parsed.name)}. Available skills: ${available.join(", ")}.`
    return refused("field", { field: "name", available, note })
  }
  if (!guided && bundles(product, found.name)) {
    return answered(`Skill ${found.name}. ${bundledNote(product)}`, {
      ok: true,
      name: found.name,
      text: bundledPages(product),
    })
  }
  return answered(`Skill ${found.name}.`, { ok: true, name: found.name, text: found.markdown })
}

export async function readSkillBeside(raw: unknown, host: DeckHost): Promise<Answer> {
  const answer = readSkillTool(raw, false, host.admin !== undefined)
  const parsed = readOptionalName(raw, "")
  const tab = host.openTab?.()
  if (answer.fields.ok !== true || !parsed.ok || tab === undefined) return answer
  if (parsed.name === undefined) {
    const file = await host.open(tab.deck)
    const film = file.ok && deckProduct(file.fold) === "motion"
    return film ? answered(filmIndexNote, answer.fields) : answer
  }
  const name = nameIn(parsed.name)
  if (name === usedInFilms) return answer
  const [bare, read] = productIn(name)
  const differs = () => {
    const text = guide(name, read)?.markdown
    return products.some((product) => guide(name, product)?.markdown !== text)
  }
  const opened = bare === name && name !== adminGuide && differs() ? await host.open(tab.deck) : undefined
  const open = opened?.ok === true ? deckProduct(opened.fold) : read
  if (open === read || guide(name, open)?.markdown === guide(name, read)?.markdown) return answer
  if (open === "motion" && name === bundledGuides.deck[0])
    return answered(filmFirst, { ok: true, name: bundledGuides.motion[0], text: bundledPages(open) })
  return answered([answer.fields.note, ...openFileNotes[open]].join(" "), answer.fields)
}

export function getStyleTool(raw: unknown): Answer {
  const parsed = readOptionalName(raw, "A style name from the list.")
  if (!parsed.ok) return parsed.result
  if (parsed.name === undefined) {
    const listed = offeredStyles.map(({ id }) => ({ name: id, summary: styleText(id)!.summary }))
    return answered("Call airdesign_get_style with a style name to read its guide and parameters.", {
      ok: true,
      styles: listed,
    })
  }
  const found = offeredStyle(nameIn(parsed.name))
  const text = found === undefined ? undefined : styleText(found.style.id)
  if (found === undefined || text === undefined) {
    const available = offeredStyles.map(({ id }) => id)
    const note = `No style named ${quote(parsed.name)}. Available styles: ${available.join(", ")}.`
    return refused("field", { field: "name", available, note })
  }
  const name = found.style.id
  const note =
    found.retired !== undefined
      ? retiredNote(found.retired, found.style.name)
      : found.style.variants.length === 0
        ? `Style ${name}.`
        : `Style ${name}. A variant goes in variables({ style, variant }).`
  return answered(note, { ok: true, name, text: text.markdown, parameters: text.parameters })
}
