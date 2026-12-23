import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

import { callTool, type Session, type ToolAnswer } from "../three-slides/deck.ts"

export type Ask = (name: string, args: Record<string, unknown>) => Promise<ToolAnswer>

export type Picture = {
  readonly decks: number
  readonly slides: number
  readonly image?: { readonly data: Buffer; readonly type: string }
  readonly fault?: string
}

export const pictureFile = "slide.jpg"

export const slidesScript = "({ slides: get().slides })"

export const screenshotScript = (slide: string): string => `screenshot({ target: ${JSON.stringify(slide)} })\nnull`

export const idOf = (slide: unknown): string | undefined =>
  typeof slide === "string"
    ? slide
    : typeof slide === "object" && slide !== null && typeof (slide as { id?: unknown }).id === "string"
      ? (slide as { id: string }).id
      : undefined

export const takePicture = async (ask: Ask): Promise<Picture> => {
  const state = (await ask("airdesign_get_app_state", {})).structuredContent ?? {}
  const decks = (state["decks"] ?? []) as readonly { readonly deck?: string }[]
  const deck = decks[0]?.deck
  if (deck === undefined) return { decks: 0, slides: 0, fault: "the person has no deck" }
  const read = (await ask("airdesign_execute", { deck, script: slidesScript })).structuredContent?.["result"]
  const slides = ((read as { slides?: unknown } | undefined)?.slides ?? []) as readonly unknown[]
  const first = idOf(slides[0])
  if (first === undefined) return { decks: decks.length, slides: 0, fault: "the deck has no slide" }
  const shot = await ask("airdesign_execute", { deck, script: screenshotScript(first) })
  const image = (shot.content ?? []).find((part) => part.type === "image" && typeof part.data === "string")
  const fault =
    image === undefined
      ? "the screenshot answered no picture"
      : decks.length !== 1
        ? `the person has ${decks.length} decks, not 1`
        : slides.length !== 1
          ? `the deck has ${slides.length} slides, not 1`
          : undefined
  return {
    decks: decks.length,
    slides: slides.length,
    ...(image === undefined
      ? {}
      : { image: { data: Buffer.from(image.data!, "base64"), type: image.mimeType ?? "image/jpeg" } }),
    ...(fault === undefined ? {} : { fault }),
  }
}

if (import.meta.main) {
  const workspace = process.env["TRIAL_WORKSPACE"] ?? process.cwd()
  const run = path.join(workspace, "..")
  const session = JSON.parse(readFileSync(path.join(run, "session.json"), "utf8")) as Session
  let id = 0
  const picture = await takePicture((name, args) => callTool(session, name, args, ++id))
  if (picture.image !== undefined) writeFileSync(path.join(run, pictureFile), picture.image.data)
  console.log(
    `${picture.decks} deck(s), ${picture.slides} slide(s), ${picture.image === undefined ? "no" : "a"} picture`,
  )
  if (picture.fault !== undefined) {
    console.log(picture.fault)
    process.exitCode = 1
  }
}
