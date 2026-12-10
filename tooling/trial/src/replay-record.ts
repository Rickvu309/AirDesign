import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"

export type RecordedCall = {
  readonly tool: string
  readonly input: Readonly<Record<string, unknown>>
  readonly ok: boolean
  readonly rev?: number
  readonly deck?: string
  readonly runId?: string
  readonly slides?: readonly string[]
  readonly style?: string
}

export type Recorded = {
  readonly name: string
  readonly calls: readonly RecordedCall[]
  readonly firstSeen: Readonly<Record<string, number>>
}

export const recordedSuffix = ".calls.json"

const toolPrefix = /^mcp__airdesign__airdesign_/

const prefixPattern = /\bm[0-9a-z]{11}(?=:)/g

type Part = Record<string, unknown>

const partsOf = (line: string): Part[] => {
  if (line.trim() === "") return []
  let parsed: unknown
  try {
    parsed = JSON.parse(line)
  } catch {
    return []
  }
  const content = (parsed as { message?: { content?: unknown } } | null)?.message?.content
  return Array.isArray(content) ? content.filter((part): part is Part => typeof part === "object" && part !== null) : []
}

const answerText = (content: unknown): string => {
  if (typeof content === "string") return content
  if (!Array.isArray(content)) return ""
  return content
    .flatMap((part: unknown) => {
      const text = (part as { type?: unknown; text?: unknown } | null)?.text
      return typeof text === "string" ? [text] : []
    })
    .join("\n")
}

const fieldsOf = (text: string): Record<string, unknown> => {
  try {
    const parsed: unknown = JSON.parse(text)
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

const words = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined)

export const recordedOf = (name: string, transcript: string): Recorded => {
  const calls: { tool: string; input: Record<string, unknown>; answer: string }[] = []
  const waiting = new Map<string, (typeof calls)[number]>()
  for (const line of transcript.split("\n"))
    for (const part of partsOf(line)) {
      if (part["type"] === "tool_use" && toolPrefix.test(String(part["name"]))) {
        const input = part["input"]
        const call = {
          tool: String(part["name"]).replace(toolPrefix, ""),
          input: typeof input === "object" && input !== null ? (input as Record<string, unknown>) : {},
          answer: "",
        }
        calls.push(call)
        waiting.set(String(part["id"]), call)
      }
      if (part["type"] === "tool_result") {
        const call = waiting.get(String(part["tool_use_id"]))
        if (call !== undefined) call.answer = answerText(part["content"])
      }
    }
  const firstSeen: Record<string, number> = {}
  calls.forEach((call, at) => {
    for (const text of [JSON.stringify(call.input), call.answer])
      for (const found of text.match(prefixPattern) ?? []) if (!(found in firstSeen)) firstSeen[found] = at
  })
  return {
    name,
    firstSeen,
    calls: calls.map(({ tool, input, answer }) => {
      const fields = fieldsOf(answer)
      const [rev, slides, deck, runId, style] = [
        fields["rev"],
        fields["slides"],
        words(fields["deck"]),
        words(fields["runId"]),
        words(fields["style"]),
      ]
      return {
        tool,
        input,
        ok: fields["ok"] === true,
        ...(typeof rev === "number" ? { rev } : {}),
        ...(deck === undefined ? {} : { deck }),
        ...(runId === undefined ? {} : { runId }),
        ...(Array.isArray(slides) ? { slides: slides.filter((each): each is string => typeof each === "string") } : {}),
        ...(style === undefined ? {} : { style }),
      }
    }),
  }
}

const walk = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true })
    .toSorted((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .flatMap((entry) => {
      const at = path.join(folder, entry.name)
      if (entry.isDirectory() || (entry.isSymbolicLink() && statSync(at).isDirectory()))
        return entry.name === "checkouts" || entry.name === "workspace" ? [] : walk(at)
      return entry.name === "transcript.jsonl" || entry.name.endsWith(recordedSuffix) ? [at] : []
    })

export const nameOf = (root: string, file: string): string => {
  const relative = path.relative(root, file)
  const plain = relative.endsWith(recordedSuffix)
    ? relative.slice(0, -recordedSuffix.length)
    : path.dirname(relative) === "."
      ? path.basename(root)
      : path.dirname(relative)
  return plain.split(path.sep).join("/")
}

export const readRecorded = (source: string): Recorded[] => {
  if (!existsSync(source)) throw new Error(`no transcripts at ${source}`)
  const root = statSync(source).isDirectory() ? source : path.dirname(source)
  const files = statSync(source).isDirectory() ? walk(source) : [source]
  return files.flatMap((file) => {
    const name = nameOf(root, file)
    if (file.endsWith(recordedSuffix)) return [{ ...(JSON.parse(readFileSync(file, "utf8")) as Recorded), name }]
    const recorded = recordedOf(name, readFileSync(file, "utf8"))
    return recorded.calls.length === 0 ? [] : [recorded]
  })
}
