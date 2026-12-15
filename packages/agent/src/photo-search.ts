import { told, type Answer } from "./answer.js"
import type { PhotoAsk } from "./deck-host.js"
import type { AccountHost } from "./operation.js"

const photoOrientations = ["landscape", "portrait", "square"] as const
const photoFields: readonly string[] = ["query", "orientation", "count"]
const mostPhotos = 8
const shownPhotos = 6
const longestQuery = 100

const notSetUp =
  "Photo search is not set up on this server: it needs PEXELS_API_KEY. Tell the person, and use their own photos through uploadLink() or https image addresses they give you."
const atLimit =
  "Pexels allows this server only so many searches an hour, and they are used up. Try again later, or use the person's own photos through uploadLink()."
const tooMany =
  "This call already searched photos as many times as one call may. Place what you found, then search again in another call."
const noAnswer = "Pexels did not answer. Send the call again, or use the person's own photos through uploadLink()."
const placing =
  'Place one with fill: { image: photo.image } and fit: "fill", and print its credit as the slide\'s source line.'
const noneFound = 'No photo matched. Try two or three plain words, such as "oak kitchen" or "linen sofa".'

const refusedField = (field: string, note: string) =>
  told(false, { ok: false, refusal: "field", field, note: `field ${field}. ${note}` })

type Read = { readonly ok: true; readonly ask: PhotoAsk } | { readonly ok: false; readonly answer: Answer }

function readAsk(fields: unknown): Read {
  const given = (typeof fields === "object" && fields !== null ? fields : {}) as Readonly<Record<string, unknown>>
  const stray = Object.keys(given).find((field) => !photoFields.includes(field))
  if (stray !== undefined)
    return {
      ok: false,
      answer: refusedField(stray, `photos takes no ${stray}. Its fields: ${photoFields.join(", ")}.`),
    }
  const { query, orientation, count } = given
  if (typeof query !== "string" || query.trim() === "" || query.length > longestQuery)
    return {
      ok: false,
      answer: refusedField(
        "query",
        `Give the words to look for, up to ${String(longestQuery)} characters, such as "warm oak living room".`,
      ),
    }
  if (orientation !== undefined && !(photoOrientations as readonly unknown[]).includes(orientation))
    return {
      ok: false,
      answer: refusedField("orientation", `Name ${photoOrientations.join(", ")}, or leave orientation out.`),
    }
  if (count !== undefined && (!Number.isInteger(count) || (count as number) < 1 || (count as number) > mostPhotos))
    return {
      ok: false,
      answer: refusedField("count", `Give a whole number from 1 to ${String(mostPhotos)}, or leave count out.`),
    }
  return {
    ok: true,
    ask: {
      query: query.trim(),
      orientation: orientation as PhotoAsk["orientation"],
      count: (count as number | undefined) ?? shownPhotos,
    },
  }
}

export async function runPhotoSearch(
  host: AccountHost,
  fields: unknown,
): Promise<{ readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly answer: Answer }> {
  const read = readAsk(fields)
  if (!read.ok) return read
  if (host.photos === undefined)
    return { ok: false, answer: told(false, { ok: false, refusal: "setup", note: notSetUp }) }
  const found = await host.photos(read.ask)
  if (!found.ok)
    return {
      ok: false,
      answer: told(false, {
        ok: false,
        refusal: found.refusal,
        note: { limit: atLimit, many: tooMany, server: noAnswer }[found.refusal],
      }),
    }
  const photos = found.photos.slice(0, read.ask.count)
  return { ok: true, value: { photos, note: photos.length === 0 ? noneFound : placing } }
}
