import * as doom from "@airdesign/doom"
import { warmDoomFonts } from "@airdesign/render"
import { useEffect, useMemo, useReducer, useRef } from "react"
import { picturesOn } from "./slide-screenshot-report"
import { type AssetUrls, assetsShown } from "./use-asset-urls"

const ahead = 2
const fontWait = 10_000
const copiesWait = 10_000
const drawingBytesMost = 30_000_000

type Pictures = Map<string, HTMLImageElement>

const savesData = () =>
  (navigator as { readonly connection?: { readonly saveData?: boolean } }).connection?.saveData === true

const recolored = (node: doom.Node) =>
  (doom.propOf(node, "fills") ?? []).flatMap((paint) => (paint.kind === "image" && paint.recolor ? paint.asset : []))

type AssetUrl = (asset: string) => string | undefined

function picturesOf(view: doom.Doom, slide: doom.NodeId | undefined): readonly string[] {
  const node = slide === undefined ? undefined : view.nodes.get(slide)
  const films = new Set(doom.filmMedia(view))
  return node === undefined ? [] : [...assetsShown(view, node)].filter((asset) => !films.has(asset))
}

function arrived(
  held: Pictures,
  url: string,
  priority: "auto" | "low" | "high",
  masks: ReadonlySet<string>,
): Promise<boolean> {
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
  assetUrl: AssetUrl,
  copyUrl?: AssetUrl,
): (asset: string, shown?: object) => string | undefined {
  const pictures = useRef<Pictures>(new Map())
  const whole = useRef(new Set<string | undefined>())
  const copies = useRef(new Map<string, string | undefined>())
  const [, repaint] = useReducer((times: number) => times + 1, 0)
  const copied = useMemo(() => {
    if (copyUrl === undefined || savesData()) return []
    const masked = new Set([...view.nodes.values()].flatMap(recolored))
    const soft = picturesOf(view, slides[at]).filter((asset) => !masked.has(asset))
    for (const asset of soft) if (!copies.current.has(asset)) copies.current.set(asset, undefined)
    return soft
  }, [view, at])
  useEffect(() => {
    if (savesData()) return
    const held = pictures.current
    const urlOf = (asset: string) => assetUrl(asset) ?? []
    const coming = slides.slice(at, at + 1 + ahead)
    const wanted = coming.map((slide) => picturesOf(view, slide).flatMap(urlOf))
    const near = wanted.flat()
    const masks = new Set([...view.nodes.values()].flatMap(recolored).flatMap(urlOf))
    const paintWhole = (urls: readonly (string | undefined)[]) => {
      if (urls.every((url) => whole.current.has(url))) return
      for (const url of urls) whole.current.add(url)
      repaint()
    }
    const waiting = copied.filter((asset) => !whole.current.has(assetUrl(asset)))
    const asking: Pictures = new Map()
    const asked = waiting.map(async (asset) => {
      const url = copyUrl!(asset)!
      if (!(await arrived(asking, url, "high", new Set()))) return paintWhole([assetUrl(asset)])
      copies.current.set(asset, url)
      repaint()
    })
    const late = new Promise((done) => setTimeout(done, copiesWait))
    const lineFree = Promise.race([Promise.all(asked), late]).then(() => {
      if (waiting.some((asset) => copies.current.get(asset) !== undefined)) return
      keepOnly(asking, [], [])
      paintWhole(waiting.map(assetUrl))
    })
    let current = true
    const load = async () => {
      for (const [step, urls] of wanted.entries()) {
        const here = urls.every((url) => held.get(url)?.complete === true)
        keepOnly(held, near, here ? near : urls)
        if (step === 0) {
          const all = await Promise.all(
            urls.map(async (url, nth) => {
              if (nth > 0 && waiting.length > 0) await lineFree
              if (!current) return false
              const here = await arrived(held, url, "auto", masks)
              if (here && waiting.length > 0)
                void held
                  .get(url)
                  ?.decode()
                  .finally(() => paintWhole([url]))
                  .catch(() => undefined)
              return here
            }),
          )
          await warmDoomFonts(document, view, slides.slice(at, at + 1), fontWait)
          if (!current || all.includes(false)) return
        }
        for (const url of step === 0 ? [] : urls) {
          if (!current || !(await arrived(held, url, "low", masks))) return
          whole.current.add(url)
        }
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
  return (asset, shown) => {
    const url = assetUrl(asset)
    return shown === undefined || !copies.current.has(asset) || whole.current.has(url) ? url : copies.current.get(asset)
  }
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
