import { guide, guides, styles, styleText } from "@airdesign/taste"

import { bytesOf } from "@airdesign/doom"

import { answered, refused, type Answer } from "./answer.js"
import { skillBytes } from "./budget.js"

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

function skillIndex() {
  const entries = guides()
    .filter((each) => each.listed)
    .map(({ name, description }) => ({ name, when: description }))
  const markdown = [
    "# AirDesign skills",
    "",
    "Call `airdesign_read_skill` with a skill name to read its guide, or several names separated by commas to read them in one call. Start with `air-mode`; it names every other guide.",
    "",
    ...entries.map((entry) => `- \`${entry.name}\`: ${entry.when}`),
  ].join("\n")
  return { markdown, skills: entries }
}

export function readSkillTool(raw: unknown): Answer {
  const parsed = readOptionalName(raw, "A skill name from the index.")
  if (!parsed.ok) return parsed.result
  if (parsed.name === undefined) {
    const index = skillIndex()
    return answered("Call airdesign_read_skill with a skill name to read its guide.", {
      ok: true,
      skills: index.skills,
      text: index.markdown,
    })
  }
  const asked = [
    ...new Set(
      parsed.name
        .split(",")
        .map(nameIn)
        .filter((name) => name !== ""),
    ),
  ]
  const missing = asked.filter((name) => guide(name) === undefined)
  if (asked.length === 0 || missing.length > 0) {
    const available = guides().map((entry) => entry.name)
    const note = `No skill named ${missing.map((name) => `"${name}"`).join(", ") || `"${parsed.name}"`}. Available skills: ${available.join(", ")}.`
    return refused("field", { field: "name", available, note })
  }
  const read: { readonly name: string; readonly markdown: string }[] = []
  let bytes = 0
  for (const name of asked) {
    const found = guide(name)!
    if (read.length > 0 && bytes + bytesOf(found.markdown) > skillBytes) break
    read.push(found)
    bytes += bytesOf(found.markdown)
  }
  const rest = asked.slice(read.length)
  if (asked.length === 1)
    return answered(`Skill ${read[0]!.name}.`, { ok: true, name: read[0]!.name, text: read[0]!.markdown })
  const more = rest.length === 0 ? "" : ` Read ${rest.join(", ")} in another call.`
  return answered(`Skills ${read.map(({ name }) => name).join(", ")}.${more}`, {
    ok: true,
    names: read.map(({ name }) => name),
    text: read.map(({ markdown }) => markdown).join("\n\n"),
  })
}

export function getStyleTool(raw: unknown): Answer {
  const parsed = readOptionalName(raw, "A style name from the list.")
  if (!parsed.ok) return parsed.result
  if (parsed.name === undefined) {
    const listed = styles.map(({ id }) => ({ name: id, summary: styleText(id)!.summary }))
    return answered("Call airdesign_get_style with a style name to read its guide and parameters.", {
      ok: true,
      styles: listed,
    })
  }
  const name = nameIn(parsed.name)
  const text = styleText(name)
  if (text === undefined) {
    const available = styles.map(({ id }) => id)
    const note = `No style named "${parsed.name}". Available styles: ${available.join(", ")}.`
    return refused("field", { field: "name", available, note })
  }
  const note =
    text.parameters.length === 0 ? `Style ${name}.` : `Style ${name}. A variant goes in variables({ style, variant }).`
  return answered(note, { ok: true, name, text: text.markdown, parameters: text.parameters })
}
