import { httpDoomRemote, openDoomDeck } from "@airdesign/live"
import * as doom from "@airdesign/doom"
import { DoomSlide } from "@airdesign/render"
import { createElement } from "react"
import { createRoot } from "react-dom/client"
import { filmPictureOf } from "@/film-read/film-picture"
import { hasLayers } from "@/film-read/read-film"
import { photoAddresses, type AssetUrl } from "@/decks/thumbnail-photos"

export const thumbnailWidth = 640

const remote = httpDoomRemote()

async function doomAt(deck: string, rev: number): Promise<doom.Doom | null> {
  const opened = await openDoomDeck(remote, deck)
  if (!opened.ok) {
    const trashed = await remote.open({ deck, trashed: true, onces: [] })
    return trashed.ok ? trashed.fold : null
  }
  if (opened.deck.server().rev < rev) await opened.deck.catchUp()
  if (opened.deck.pending().length > 0) void opened.deck.sync()
  return opened.deck.view()
}

export type Words = ReadonlyMap<string, string>
export type Thumbnail = {
  readonly markup: string
  readonly size: { readonly width: number; readonly height: number }
  readonly words?: Words
  readonly photos?: ReadonlyMap<string, string>
  readonly partial?: boolean
}

function wordsOn(shown: doom.Doom): Words {
  const words = [...shown.nodes.values()].flatMap((node): [string, string][] => {
    const chars = "text" in node && typeof node.text === "object" ? node.text.chars.trim() : ""
    return chars === "" ? [] : [[node.id, chars]]
  })
  return new Map(words)
}

function paintMarkup(shown: doom.Doom, slide: doom.NodeId, assetUrl: AssetUrl): Promise<string> {
  const host = document.createElement("div")
  const root = createRoot(host)
  return new Promise((resolve) => {
    const watch = new MutationObserver(() => {
      if (host.firstElementChild === null || host.querySelector("[data-fonts-pending]") !== null) return
      watch.disconnect()
      const markup = host.innerHTML
      root.unmount()
      resolve(markup)
    })
    watch.observe(host, { attributes: true, childList: true, subtree: true })
    root.render(createElement(DoomSlide, { doom: shown, slide, width: thumbnailWidth, assetUrl }))
  })
}

async function paintFilm(deck: string, shown: doom.Doom): Promise<Thumbnail | null> {
  const picture = await filmPictureOf(deck, shown)
  if (picture === null) return null
  const { address, width, height, whole } = picture
  const markup = `<img src="${address}" alt="" draggable="false" style="display:block;width:100%">`
  return { markup, size: { width, height }, words: wordsOn(shown), partial: !whole }
}

async function paintOnce(deck: string, rev: number, room?: number): Promise<Thumbnail | null> {
  const shown = await doomAt(deck, rev)
  const slide = shown === null ? undefined : doom.slidesOf(shown)[0]?.id
  if (shown === null || slide === undefined) return null
  const { size } = doom.deckOf(shown)
  if (hasLayers(shown)) return paintFilm(deck, shown)
  const { photos, assetUrl } = photoAddresses(deck, size, room)
  const markup = await paintMarkup(shown, slide, assetUrl)
  return { markup, size: { width: size.w, height: size.h }, words: wordsOn(shown), photos }
}

export type Paint = (deck: string, rev: number, room?: number) => Promise<Thumbnail | null>

export function paintedOnce(paint: Paint): Paint {
  const held = new Map<string, Promise<Thumbnail | null>>()
  return (deck, rev, room) => {
    const key = `${deck}:${String(rev)}:${String(room)}`
    const kept = held.get(key)
    if (kept !== undefined) return kept
    const answer = Promise.resolve()
      .then(() => paint(deck, rev, room))
      .catch(() => null)
      .then((painted) => {
        if (painted === null || painted.partial === true) held.delete(key)
        return painted
      })
    held.set(key, answer)
    return answer
  }
}

export const deckThumbnail = paintedOnce(paintOnce)
