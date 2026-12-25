import { mediaViewPath } from "@airdesign/catalog"
import { httpDoomRemote, openDoomDeck } from "@airdesign/live"
import * as doom from "@airdesign/doom"
import { DoomSlide } from "@airdesign/render"
import { createElement } from "react"
import { createRoot } from "react-dom/client"

export const thumbnailWidth = 640

const fontsWaitMilliseconds = 4000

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
}

const storedPicture = /^[0-9a-f]{64}$/

function wordsOn(shown: doom.Doom): Words {
  const words = [...shown.nodes.values()].flatMap((node): [string, string][] => {
    const chars = "text" in node && typeof node.text === "object" ? node.text.chars.trim() : ""
    return chars === "" ? [] : [[node.id, chars]]
  })
  return new Map(words)
}

function paintMarkup(deck: string, shown: doom.Doom, slide: doom.NodeId): Promise<string | null> {
  const host = document.createElement("div")
  const root = createRoot(host)
  const assetUrl = (asset: string) => (storedPicture.test(asset) ? mediaViewPath(deck, asset) : undefined)
  root.render(createElement(DoomSlide, { doom: shown, slide, width: thumbnailWidth, assetUrl }))
  return new Promise((resolve) => {
    const started = Date.now()
    const settle = () => {
      const pending = host.querySelector("[data-fonts-pending]") !== null
      const drawn = host.firstElementChild !== null
      if (drawn && !pending) {
        const markup = host.innerHTML
        root.unmount()
        resolve(markup)
        return
      }
      if (Date.now() - started > fontsWaitMilliseconds) {
        root.unmount()
        resolve(null)
        return
      }
      setTimeout(settle, 30)
    }
    settle()
  })
}

async function paintOnce(deck: string, rev: number): Promise<Thumbnail | null> {
  const shown = await doomAt(deck, rev)
  const slide = shown === null ? undefined : doom.slidesOf(shown)[0]?.id
  if (shown === null || slide === undefined) return null
  const markup = await paintMarkup(deck, shown, slide)
  const { w, h } = doom.deckOf(shown).size
  return markup === null ? null : { markup, size: { width: w, height: h }, words: wordsOn(shown) }
}

export type Paint = (deck: string, rev: number) => Promise<Thumbnail | null>

export function paintedOnce(paint: Paint): Paint {
  const held = new Map<string, Promise<Thumbnail | null>>()
  return (deck, rev) => {
    const key = `${deck}:${String(rev)}`
    const kept = held.get(key)
    if (kept !== undefined) return kept
    const answer = Promise.resolve()
      .then(() => paint(deck, rev))
      .catch(() => null)
      .then((painted) => {
        if (painted === null) held.delete(key)
        return painted
      })
    held.set(key, answer)
    return answer
  }
}

export const deckThumbnail = paintedOnce(paintOnce)
