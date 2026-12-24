import { pngName, type ExportFormat } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { fellBackFonts, retryFallenFonts } from "@airdesign/render"
import { gestureFor } from "@/lib/gestures"
import { useEffect, useRef, useState } from "react"
import { chosenSlides, firstChoice, type ExportChoice } from "@/export/export-choice"
import { pagesToPrint } from "@/export/printed-slides"
import { pngDownload, saveFile, slidePngs } from "@/export/slide-pngs"
import type { LiveView } from "@/lib/doom-slice"

export type ExportTarget = {
  readonly name: string
  readonly live: LiveView
  readonly slides: readonly doom.NodeId[]
  readonly current: number
  readonly skipped: readonly boolean[]
  readonly assetUrl: (asset: string) => string | undefined
}

export type ExportStart = "choosing" | "failed" | "share"

type Printing = {
  readonly view: doom.Doom
  readonly slides: readonly doom.NodeId[]
  readonly run: number
  readonly format: ExportFormat
}

export type ExportFlow = {
  readonly failed: false | "paint" | "fonts" | "capacity"
  readonly exported: boolean
  readonly dismissExported: () => void
  readonly tryAgain: () => void
  readonly control: ReturnType<typeof useFlowState>
}

function useFlowState(target: ExportTarget, start: ExportStart | undefined) {
  const [open, setOpen] = useState(start === "choosing" || start === "share")
  const [tab, setTab] = useState<"share" | "export">(start === "choosing" ? "export" : "share")
  const [choice, setChoice] = useState<ExportChoice>(() => firstChoice(target.slides.length))
  const [printing, setPrinting] = useState<Printing | null>(null)
  const [failed, setFailed] = useState<ExportFlow["failed"]>(start === "failed" ? "paint" : false)
  const [exported, setExported] = useState(false)
  const runs = useRef(0)
  const saving = useRef<AbortController | null>(null)
  useEffect(() => () => saving.current?.abort(), [])

  function print(next: ExportChoice) {
    const chosen = chosenSlides(next, target.slides.length, target.current)
    if (chosen === null) return
    const pages = pagesToPrint(
      target.slides,
      chosen,
      target.skipped,
      next.slides === "current" || next.format === "pptx",
    )
    if (pages === null) return
    runs.current += 1
    setFailed(false)
    retryFallenFonts(document)
    const started = { view: target.live.view(), slides: pages, run: runs.current, format: next.format }
    setPrinting(started)
    if (next.format === "png") void savePng(started)
  }

  async function savePng({ view, slides, run }: Printing) {
    const stop = new AbortController()
    saving.current = stop
    const count = target.slides.length
    const product = doom.deckProduct(view)
    const named = slides.map((id) => ({
      id,
      name: pngName(target.name, product, target.slides.indexOf(id) + 1, count),
    }))
    try {
      const made = await slidePngs(view, named, target.assetUrl, stop.signal)
      if (stop.signal.aborted) return
      if (typeof made === "string") {
        fail(run, made)
        return
      }
      const saved = await pngDownload(target.name, product, made)
      if (stop.signal.aborted || !ready(run)) return
      saveFile(saved)
      printed(run, fellBackFonts(document, view, slides).length > 0)
    } catch {
      if (!stop.signal.aborted) fail(run, "paint")
    }
  }

  function ready(run: number) {
    if (runs.current !== run) return false
    setOpen(false)
    return true
  }

  function printed(run: number, fellBack: boolean) {
    if (runs.current !== run) return
    setPrinting(null)
    setExported(true)
    if (fellBack) setFailed("fonts")
  }

  function fail(run: number, reason: "paint" | "fonts" | "capacity") {
    if (runs.current !== run) return
    setPrinting(null)
    setOpen(false)
    setFailed(reason)
  }

  return {
    target,
    open,
    tab,
    choice,
    printing,
    failed,
    exported,
    setTab,
    setChoice,
    print,
    dismissExported: () => setExported(false),
    openDialog: (nextTab: "share" | "export" = "share", format?: ExportFormat) => {
      setTab(nextTab)
      if (format !== undefined) setChoice((was) => ({ ...was, format }))
      if (open) return
      setFailed(false)
      setChoice(firstChoice(target.slides.length, format ?? choice.format))
      setOpen(true)
    },
    close: () => {
      saving.current?.abort()
      setPrinting(null)
      setOpen(false)
    },
    ready,
    printed,
    fail,
  }
}

export function useExport(target: ExportTarget, start?: ExportStart): ExportFlow {
  const control = useFlowState(target, start)
  return {
    failed: control.failed,
    exported: control.exported,
    dismissExported: control.dismissExported,
    tryAgain: () => control.print(control.choice),
    control,
  }
}

export function usePrintKeyHeld() {
  useEffect(() => {
    function hold(event: KeyboardEvent) {
      if (gestureFor(event, "editor") === "actions") event.preventDefault()
    }
    window.addEventListener("keydown", hold)
    return () => window.removeEventListener("keydown", hold)
  }, [])
}
