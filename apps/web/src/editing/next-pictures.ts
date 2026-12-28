import * as doom from "@airdesign/doom"
import { warmDoomFonts } from "@airdesign/render"
import { useEffect, useRef } from "react"
import { picturesOn } from "./slide-screenshot-report"
import { type AssetUrls, assetsShown } from "./use-asset-urls"

const ahead = 2
const fontWait = 10_000
const drawingBytesMost = 30_000_000

type Pictures = Map<string, HTMLImageElement>

const savesData = () =>
  (navigator as { readonly connection?: { readonly saveData?: boolean } }).connection?.saveData === true

const recolored = (node: doom.Node) =>
  (doom.propOf(node, "fills") ?? []).flatMap((paint) => (paint.kind === "image" && paint.recolor ? paint.asset : []))

function arrived(held: Pictures, url: string, priority: "auto" | "low", masks: ReadonlySet<string>): Promise<boolean> {
  const known = held.get(url)
  if (known?.complete === true) return Promise.resolve(true)
  const picture = known ?? new Image()
  return new Promise((done) => {
    picture.addEventListener("load", () => done(true))
    picture.addEventListener("error", () => {
      held.delete(url)
      done(false)
    })
    if (known !== undefined) return
    held.set(url, picture)
    if (masks.has(url)) picture.crossOrigin = "anonymous"
    picture.fetchPriority = priority
    picture.src = url
  })
}

function keepOnly(held: Pictures, urls: readonly string[], unfinished: readonly string[]): void {
  for (const [url, picture] of held) {
    if (picture.complete ? urls.includes(url) : unfinished.includes(url)) continue
    held.delete(url)
    picture.removeAttribute("src")
  }
}

export function useNextPictures(
  view: doom.Doom,
  slides: readonly doom.NodeId[],
  at: number,
  assetUrl: (asset: string) => string | undefined,
): void {
  const pictures = useRef<Pictures>(new Map())
  useEffect(() => {
    if (savesData()) return
    const held = pictures.current
    const films = new Set(doom.filmMedia(view))
    const urlOf = (asset: string) => (films.has(asset) ? [] : (assetUrl(asset) ?? []))
    const coming = slides.slice(at, at + 1 + ahead)
    const wanted = coming.map((slide) => [...assetsShown(view, view.nodes.get(slide)!)].flatMap(urlOf))
    const near = wanted.flat()
    const masks = new Set([...view.nodes.values()].flatMap(recolored).flatMap(urlOf))
    let current = true
    const load = async () => {
      for (const [step, urls] of wanted.entries()) {
        const here = urls.every((url) => held.get(url)?.complete === true)
        keepOnly(held, near, here ? near : urls)
        if (step === 0) {
          const all = await Promise.all(urls.map((url) => arrived(held, url, "auto", masks)))
          await warmDoomFonts(document, view, slides.slice(at, at + 1), fontWait)
          if (!current || all.includes(false)) return
        }
        for (const url of step === 0 ? [] : urls) if (!current || !(await arrived(held, url, "low", masks))) return
        for (const url of step === 1 ? urls : [])
          if (current)
            await held
              .get(url)
              ?.decode()
              .catch(() => undefined)
        if (!current) return
      }
    }
    void load()
    window.addEventListener("online", load)
    return () => {
      current = false
      window.removeEventListener("online", load)
    }
  }, [view, at])
}

export function useDrawingsAhead(
  lead: AssetUrls["lead"],
  view: () => doom.Doom,
  slides: readonly doom.NodeId[],
  at: number,
  presenting: boolean,
): void {
  const opened = useRef<number | null>(at)
  const latest = useRef(view)
  useEffect(() => {
    latest.current = view
  })
  useEffect(() => {
    if (opened.current !== at || presenting) opened.current = null
    const soon = opened.current === null ? 2 : 1
    const after = slides.slice(at)
    lead({
      slides: presenting ? after : savesData() ? after.slice(0, soon) : [...after, ...slides.slice(0, at)],
      on: (slide) => picturesOn(latest.current(), slide),
      soon,
      bytesMost: presenting ? Infinity : drawingBytesMost,
    })
  }, [lead, slides, at, presenting])
}
