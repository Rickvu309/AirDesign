import { readStoredPicture } from "@airdesign/catalog"

import { refused, told } from "../answer.js"
import type { RecordingAsk } from "../deck-host.js"
import { defineOperation, type OperationContext } from "../operation.js"
import { recordingTold } from "../recording-told.js"

const mostMoments = 20
const longest = 62
const howToAsk =
  "Give the SHA-256 of the file as 64 small hex letters and its size in bytes, as shasum -a 256 and wc -c print them."

function momentsOf(at: OperationContext, seconds: unknown): readonly number[] | undefined {
  if (seconds === undefined) return undefined
  const given: readonly unknown[] = Array.isArray(seconds) ? seconds : [seconds]
  const right = given.every((each): each is number => typeof each === "number" && each >= 0 && each <= longest)
  if (right && given.length > 0 && given.length <= mostMoments) return given
  return at.refuse(
    refused("field", { field: "at", note: `Give at as up to ${String(mostMoments)} seconds, as in [3.5, 12].` }),
  )
}

function askOf(at: OperationContext, sha256: unknown, bytes: unknown, seconds: unknown): RecordingAsk {
  const file = readStoredPicture(sha256)
  if (file === undefined) return at.refuse(refused("field", { field: "sha256", note: howToAsk }))
  if (typeof bytes !== "number" || !Number.isSafeInteger(bytes) || bytes < 1)
    return at.refuse(refused("field", { field: "bytes", note: howToAsk }))
  const moments = momentsOf(at, seconds)
  return { sha256: file, bytes, ...(moments === undefined ? {} : { at: moments }) }
}

const sending = (url: string, headers: Readonly<Record<string, string>>) =>
  [
    "curl -sS -f -X PUT",
    ...Object.entries(headers)
      .filter(([name]) => name !== "content-length")
      .map(([name, value]) => `-H '${name}: ${value}'`),
    `--data-binary @recording.mp4 '${url}'`,
  ].join(" ")

export const recording = defineOperation({
  name: "recording",
  fields: ["sha256", "bytes", "at"],
  product: "motion",
  guide: "film-recordings",
  example: `recording({ sha256: "${"0f".repeat(32)}", bytes: 5120000 })`,
  run: async (at, { sha256, bytes, at: seconds }) => {
    const ask = askOf(at, sha256, bytes, seconds)
    if (at.photo === undefined)
      return at.refuse(refused("field", { field: "sha256", note: "This server does not read recordings." }))
    const found = await at.photo.recording(ask)
    if (!found.ok) return at.refuse(told(false, { ...found, field: "sha256" }))
    if ("send" in found)
      return {
        send: sending(found.send.url, found.send.headers),
        note: "The file is not here yet. Run send on the machine that has it, with its real name in place of recording.mp4. Then make this same call again.",
      }
    if ("pictures" in found) {
      await at.look(found.pictures, false)
      const ends = Math.round(found.seconds * 10) / 10
      return {
        pictures: found.pictures.map((image, each) => ({ at: Math.min(ends, ask.at![each]!), image })),
        ...(ask.at!.some((second) => second > ends)
          ? { note: `The recording ends at ${String(ends)} s, so a later second gives its last picture.` }
          : {}),
      }
    }
    const answer = recordingTold(found)
    const shown = answer.screens.flatMap((screen) => ("image" in screen ? [screen.image!] : []))
    if (shown.length > 0) await at.look(shown, false)
    return answer
  },
})
