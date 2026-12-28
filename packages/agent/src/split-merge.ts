import * as doom from "@airdesign/doom"

type Fields = Readonly<Record<string, unknown>>
type Text = doom.Props["text"]

const shadeOff = 6
const shareOff = 0.02
const sizeOff = 0.05
const looks = ["fills", "strokes", "stroke", "radius", "effects"] as const
const isHex = /^#[0-9a-f]{6}$/i

const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null

export function alike(a: unknown, b: unknown, off: number): boolean {
  if (typeof a === "number" && typeof b === "number")
    return Math.abs(a - b) <= Math.max(off, shareOff * Math.max(Math.abs(a), Math.abs(b)))
  if (typeof a === "string" && typeof b === "string" && isHex.test(a) && isHex.test(b)) {
    const [one, other] = [doom.channels(a as doom.Hex), doom.channels(b as doom.Hex)]
    return one.every((channel, at) => Math.abs(channel - other[at]!) <= shadeOff)
  }
  if (!isFields(a) || !isFields(b)) return doom.sameValue(a ?? null, b ?? null)
  if (a.kind === "image" || b.kind === "image") return doom.sameValue(a, b)
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) => alike(a[key], b[key], off))
}

function mergedFields<T extends object>(film: T, was: T, now: T, off: number): T {
  const at = (from: T, key: string) => (from as Fields)[key]
  const keys = [...new Set([...Object.keys(film), ...Object.keys(now)])]
  return Object.fromEntries(
    keys.flatMap((key) => {
      const value = alike(at(film, key), at(was, key), off) ? at(now, key) : at(film, key)
      return value === undefined ? [] : [[key, value] as const]
    }),
  ) as T
}

const closed = (text: string) => text.replaceAll(/\s+/gu, "")
export const sameWords = (a: string, b: string) => closed(a) === closed(b)

export type Merged<Value> = { readonly value?: Value; readonly kept?: true; readonly unlike?: true }

function paintedAgain(film: Text, old: Text["spans"][number], says: string, look: Text["spans"][number]) {
  let from = 0
  let whole = true
  const marks: { at: number; end: number; span: Text["spans"][number] }[] = []
  for (const span of film.spans) {
    const words = film.chars.slice(from, span.end).trim()
    from = span.end
    if (words === "" || alike({ ...span, end: 0 }, { ...old, end: 0 }, 0)) continue
    const at = says.indexOf(words, marks.at(-1)?.end ?? 0)
    if (at < 0) whole = false
    else marks.push({ at, end: at + words.length, span })
  }
  const spans = marks.flatMap(({ at, end, span }, index) => [
    ...(at > (marks[index - 1]?.end ?? 0) ? [{ ...look, end: at }] : []),
    { ...span, end },
  ])
  const last = marks.at(-1)?.end ?? 0
  return { whole, spans: last < says.length ? [...spans, { ...look, end: says.length }] : spans }
}

type Given = { readonly off: number; readonly sharp: boolean }

function readsAlike(was: Text, now: Text, sharp: boolean): boolean {
  const [[old], [fresh]] = [was.spans, now.spans]
  if (!sameWords(was.chars, now.chars) || old === undefined || fresh === undefined) return false
  const oneFace = old.font === fresh.font && old.bold === fresh.bold
  return (
    alike(old.color, fresh.color, 0) &&
    Math.abs((old.size ?? 1) / (fresh.size ?? 1) - 1) < sizeOff &&
    (oneFace || !sharp)
  )
}

export function recoloured(film: Text, was: Text | undefined, color: doom.Hex): Text | undefined {
  const [[own], old] = [film.spans, was?.spans[0]?.color]
  if (own === undefined || film.spans.length > 1 || alike(own.color, color, 0)) return undefined
  return old !== undefined && !alike(own.color, old, 0) ? undefined : { ...film, spans: [{ ...own, color }] }
}

export function mergedText(film: Text, was: Text, now: Text, { off, sharp }: Given): Merged<Text> {
  const [appSays, same] = [!sameWords(now.chars, was.chars), sameWords(now.chars, film.chars)]
  const filmSays = !same && !sameWords(film.chars, was.chars)
  if (readsAlike(was, now, sharp)) return {}
  const [[own], [old], [fresh]] = [film.spans, was.spans, now.spans]
  if (own === undefined || old === undefined || fresh === undefined) return filmSays ? { kept: true } : { value: now }
  const look = mergedFields({ ...own, end: 0 }, { ...old, end: 0 }, { ...fresh, end: 0 }, off)
  const plain = film.spans.length === 1
  if (filmSays)
    return {
      ...(plain && !alike({ ...own, end: 0 }, look, 0)
        ? { value: { ...film, spans: [{ ...look, end: own.end }] } }
        : {}),
      ...(appSays ? { kept: true } : {}),
    }
  if (same)
    return !plain || alike({ ...own, end: 0 }, look, 0)
      ? {}
      : { value: { ...film, spans: [{ ...look, end: own.end }] } }
  const painted = plain ? undefined : paintedAgain(film, old, now.chars, { ...fresh, end: 0 })
  const { chars: _chars, spans: _spans, paras: _paras, ...frame } = mergedFields(film, was, now, off)
  const paras = now.paras.map((para) => mergedFields(film.paras[0]!, was.paras[0]!, para, off))
  return {
    value: { ...frame, chars: now.chars, spans: painted?.spans ?? [{ ...look, end: now.chars.length }], paras } as Text,
    ...(painted?.whole === false ? { unlike: true } : {}),
  }
}

export function mergedLooks(
  film: Partial<doom.Props>,
  was: Partial<doom.Props>,
  now: Partial<doom.Props>,
  off: number,
) {
  const props: Record<string, unknown> = {}
  const kept: string[] = []
  for (const prop of looks) {
    if (alike(was[prop], now[prop], off)) continue
    if (alike(film[prop], was[prop], off)) props[prop] = now[prop] ?? null
    else if (!alike(film[prop], now[prop], off)) kept.push(prop)
  }
  return { props, kept }
}
