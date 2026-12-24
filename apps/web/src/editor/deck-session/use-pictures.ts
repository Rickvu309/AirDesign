import * as doom from "@airdesign/doom"
import { variablesOf } from "@airdesign/taste"
import { keepMedia } from "@airdesign/live"
import { useCallback, useEffect, useRef, useState, type DragEvent, type RefObject } from "react"
import { readPicture, type PictureFile } from "@/editing/picture-file"
import { readViews } from "@/editing/use-asset-urls"
import type { ThinNotice } from "./thin-notice"
import { intentWrites } from "./editor-intents"
import { flushPictures } from "./use-media-flush"
import { pastedPicture } from "./pasted-picture"
import { isModelFile, keptIn, modelBytes, modelWrites } from "./model-drop"
import { logoNatural, pictureBox } from "./picture-box"
import { storePictures, storedWrites } from "./stored-pictures"
import type { Point } from "@/editing/slide-geometry"
import type { EditorClient } from "./use-deck"

function typing(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || target.closest("input, textarea") !== null)
}

export type Pictures = {
  readonly assetUrl: (asset: string) => string | undefined
  readonly drop: (event: DragEvent) => void
  readonly over: (event: DragEvent) => void
  readonly add: (file: Blob, name?: string) => void
  readonly reuse: (asset: string, name: string) => void
  readonly notice: ThinNotice | null
}

export function useDoomPictures(args: {
  readonly deck: string
  readonly client: EditorClient
  readonly assetUrl: (asset: string) => string | undefined
  readonly keepUrl: (asset: string, bytes: Uint8Array) => void
  readonly slide: doom.NodeId
  readonly slideBox: RefObject<HTMLDivElement | null>
  readonly scale: number
  readonly onPlaced: (id: doom.NodeId) => void
}): Pictures {
  const { keepUrl, assetUrl } = args
  const [notice, setNotice] = useState<ThinNotice | null>(null)
  const latest = useRef(args)
  useEffect(() => {
    latest.current = args
  })

  useEffect(() => {
    if (notice === null) return
    const clear = window.setTimeout(() => setNotice(null), 6000)
    return () => window.clearTimeout(clear)
  }, [notice])

  const insert = useCallback((picture: PictureFile, asset: string, at: Point | null, name: string | undefined) => {
    const now = latest.current
    const minted: doom.NodeId[] = []
    const view = now.client.view()
    const { theme, size, values } = doom.deckOf(view)
    const variables = variablesOf(theme, size, values)
    const logoRoom = {
      w: Number(variables["sizing.logoCover.logo.w"]),
      h: Number(variables["sizing.logoCover.logo.h"]),
    }
    const vectorLogo = name !== undefined && picture.type === "image/svg+xml"
    const box = pictureBox(vectorLogo ? logoNatural(picture, logoRoom) : picture, size, at)
    const { width, height, alpha } = picture
    const made = intentWrites(
      view,
      [
        {
          op: "insert",
          kind: "picture",
          parent: now.slide,
          fill: { image: asset },
          box,
          ...(name === undefined ? {} : { name }),
        },
      ],
      {
        mint: () => {
          const id = now.client.mint()
          minted.push(id)
          return id
        },
        pictures: new Map([[asset, { width, height, alpha }]]),
      },
    )
    const [placed] = minted
    if (made === null || placed === undefined || !now.client.push(made.writes).ok) return false
    now.onPlaced(placed)
    return true
  }, [])

  const place = useCallback(
    async (file: Blob, at: Point | null, name?: string) => {
      const picture = await readPicture(file)
      if (typeof picture === "string") {
        setNotice(`picture-${picture}`)
        return
      }
      setNotice(null)
      const asset = await keepMedia(latest.current.deck, picture.bytes)
      keepUrl(asset, picture.bytes)
      if (insert(picture, asset, at, name)) void flushPictures(latest.current.deck)
    },
    [keepUrl, insert],
  )

  const placeModel = useCallback(async (file: File, at: Point | null) => {
    const now = latest.current
    const keep = keptIn(now.deck)
    const made = await modelWrites(
      await modelBytes(file),
      () => now.client.view(),
      now.slide,
      at,
      now.client.mint,
      keep,
    )
    if (!made.ok) {
      setNotice(made.notice)
      return
    }
    await storePictures(now.deck, made.writes)
    if (!now.client.push(storedWrites(now.deck, now.client.view(), made.writes)).ok) return
    void flushPictures(now.deck)
    now.onPlaced(made.placed)
    setNotice(made.simplified ? "model-simplified" : null)
  }, [])

  const reuse = useCallback(
    async (asset: string, name: string) => {
      const bytes = (await readViews(latest.current.deck, [asset])).get(asset)
      const picture = bytes === undefined ? "unread" : await readPicture(new Blob([new Uint8Array(bytes)]))
      if (typeof picture === "string") {
        setNotice(`picture-${picture}`)
        return
      }
      insert(picture, asset, null, name)
    },
    [insert],
  )

  useEffect(() => {
    function paste(event: ClipboardEvent) {
      if (typing(event.target)) return
      const picture = pastedPicture(event.clipboardData)
      if (picture === undefined) return
      event.preventDefault()
      void place(picture, null)
    }
    document.addEventListener("paste", paste)
    return () => document.removeEventListener("paste", paste)
  }, [place])

  const over = useCallback((event: DragEvent) => {
    if (event.dataTransfer?.types.includes("Files") === true) event.preventDefault()
  }, [])

  const drop = useCallback(
    (event: DragEvent) => {
      const file = event.dataTransfer?.files[0]
      if (file === undefined) return
      event.preventDefault()
      const box = latest.current.slideBox.current?.getBoundingClientRect()
      const scale = latest.current.scale
      const at =
        box === undefined ? null : { x: (event.clientX - box.left) / scale, y: (event.clientY - box.top) / scale }
      if (isModelFile(file)) void placeModel(file, at)
      else void place(file, at)
    },
    [place, placeModel],
  )

  const add = useCallback(
    (file: Blob, name?: string) => {
      void place(file, null, name)
    },
    [place],
  )

  return { assetUrl, drop, over, add, reuse: (asset, name) => void reuse(asset, name), notice }
}
