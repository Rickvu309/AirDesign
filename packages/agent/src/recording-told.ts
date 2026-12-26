import { quote } from "@airdesign/taste"

import type { Recorded, RecordedBox, RecordedEvent, RecordedScreen, RecordedWords } from "./deck-host.js"

export type Recording = Extract<Recorded, { readonly seconds: number }>
type Shown = RecordedScreen & { readonly times: readonly string[] }

const mostLines = 220
const nearby = 0.015
const secret = /(?:sk|pk|rk|ghp|gho|xox[abp]|AKIA|eyJ)[-_A-Za-z0-9]{12,}/
const email = /[^\s@]+@[^\s@]+\.[^\s@]{2,}/
const digits = /\+?\d(?:[\s().-]*\d){8,18}/
const hiddenCard = /[•*xX]{2,}[\s-]*\d{4}\b/
const dateOrTime = /\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4}|\d:\d\d/
const thousands = /\d{1,3}(?:[. ]\d{3}){2,}/

const fine = (second: number) => String(Math.round(second * 10) / 10)
const spanned = (from: number, to: number) => `${fine(from)} to ${fine(to)} s`
const placed = ({ x, y, w, h }: RecordedBox) => `[${[x, y, w, h].map((side) => String(Math.round(side))).join(", ")}]`

const inside = (outer: RecordedBox, { x, y, w, h }: RecordedBox) => {
  const [middle, level] = [x + w / 2, y + h / 2]
  return middle >= outer.x && middle <= outer.x + outer.w && level >= outer.y && level <= outer.y + outer.h
}
const apart = ({ x, y, w, h }: RecordedBox, spot: { readonly x: number; readonly y: number }) =>
  Math.hypot(Math.max(x - spot.x, 0, spot.x - x - w), Math.max(y - spot.y, 0, spot.y - y - h))
const wider = ({ x, y, w, h }: RecordedBox, by: number) => ({ x: x - by, y: y - by, w: w + 2 * by, h: h + 2 * by })
const wordsIn = (screen: RecordedScreen, box: RecordedBox) =>
  (screen.words ?? []).filter((line) => inside(box, line.box))

function said(lines: readonly RecordedWords[]): string | undefined {
  if (lines.length === 0) return undefined
  const text = quote(lines.map((line) => line.text).join(" "))
  return lines.every(({ sure }) => sure) ? text : `something that seems to say ${text}, not read for sure,`
}

function privateIn(text: string): string | undefined {
  if (email.test(text)) return "an email address"
  if (secret.test(text)) return "a key or token"
  if (hiddenCard.test(text)) return "part of a card number"
  const number = digits.exec(text)?.[0]
  if (number === undefined || dateOrTime.test(text)) return undefined
  if (/^[+0]/.test(number)) return "a phone number"
  if (thousands.test(number)) return undefined
  return number.replace(/\D/g, "").length > 12 ? "a long number, such as a card or an account" : "a phone number"
}

function causeOf({ pressed, pointer }: RecordedEvent, before: RecordedScreen, near: number): string {
  if (pressed !== null)
    return `pressed ${said(wordsIn(before, pressed)) ?? "a button without words"} at ${placed(pressed)}`
  if (pointer === null) return "no pointer is seen, so what was pressed is not known"
  const under = (before.words ?? [])
    .filter((line) => apart(line.box, pointer) <= near)
    .toSorted((a, b) => apart(a.box, pointer) - apart(b.box, pointer))[0]
  const on = under === undefined ? "" : ` on ${said([under])!}`
  const spot = `[${String(Math.round(pointer.x))}, ${String(Math.round(pointer.y))}]`
  return `no press can be seen, the pointer stood${on} at ${spot}`
}

function eventTold(event: RecordedEvent, before: RecordedScreen, after: RecordedScreen, to: number, near: number) {
  const at = spanned(event.from, event.to)
  if (event.did === "scrolled")
    return `${at}: scrolled ${event.by > 0 ? "down" : "up"} by ${String(Math.abs(event.by))} in ${placed(event.box)}. Screen ${String(to)}.`
  if (event.did === "typed") {
    const read = said(wordsIn(after, wider(event.box, near)))
    return `${at}: typed at ${placed(event.box)}. ${read === undefined ? "What was typed is not read" : `The line then reads ${read}`}. Screen ${String(to)}.`
  }
  const waited =
    event.waited === null
      ? ""
      : ` Most of this time is waiting: only a small part at ${placed(event.waited)} moves. Leave it out.`
  return `${at}: ${causeOf(event, before, near)}. Changed ${placed(event.box)}. Screen ${String(to)}.${waited}`
}

function distinct(screens: readonly RecordedScreen[]) {
  const shown: Shown[] = []
  const numbers: number[] = []
  for (const screen of screens) {
    const time = spanned(screen.from, screen.to)
    const own = screen.like === null ? undefined : numbers[screen.like]
    if (own === undefined) numbers.push(shown.push({ ...screen, times: [time] }))
    else {
      numbers.push(own)
      shown[own - 1] = { ...shown[own - 1]!, times: [...shown[own - 1]!.times, time] }
    }
  }
  return { shown, numbers }
}

export function recordingTold({ seconds, width, height, screens, events }: Recording) {
  const { shown, numbers } = distinct(screens)
  const known = new Set<string>()
  let room = mostLines
  const listed = shown.map(({ picture, pointer, times, words }, at) => {
    const fresh = (words ?? []).filter(({ text }) => !known.has(text)).slice(0, Math.max(0, room))
    room -= fresh.length
    for (const { text } of fresh) known.add(text)
    const unsure = fresh.filter(({ sure }) => !sure).map(({ text }) => text)
    return {
      screen: at + 1,
      seen: times,
      ...(picture === null
        ? { note: "No picture of its own: this recording has too many screens." }
        : { image: picture }),
      ...(words === null ? { note: "Its words could not be read." } : {}),
      words: fresh.filter(({ sure }) => sure).map(({ text }) => text),
      ...(unsure.length === 0 ? {} : { unsure }),
      ...(pointer === null
        ? {}
        : { pointer: `The pointer is still in this picture, at ${placed(pointer)}. Cover or crop it.` }),
    }
  })
  const hidden = shown.flatMap(({ words }, at) =>
    (words ?? []).flatMap(({ text, box }) => {
      const kind = privateIn(text)
      return kind === undefined ? [] : [`screen ${String(at + 1)}: ${kind} in ${quote(text)} at ${placed(box)}`]
    }),
  )
  return {
    seconds: Number(fine(seconds)),
    size: { width, height },
    screens: listed,
    happened: events.map((event, at) => {
      const [before, after] = [shown[numbers[at]! - 1]!, shown[numbers[at + 1]! - 1]!]
      return eventTold(event, before, after, numbers[at + 1]!, nearby * width)
    }),
    ...(hidden.length === 0 ? {} : { private: hidden }),
    note: [
      "words lists only the lines that no earlier screen has. unsure lines may be read wrongly: look at the picture before you use one.",
      hidden.length === 0 ? "" : "Hide what private lists before a film shows that screen.",
      "Names, messages and amounts of real people are not found here, so look for them too.",
      "Places are [x, y, width, height] in the pixels of the picture.",
    ]
      .filter((each) => each !== "")
      .join(" "),
  }
}
