import { pngName, type ExportFormat } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { fellBackFonts, retryFallenFonts } from "@airdesign/render"
import { gestureFor } from "@/lib/gestures"
import { useEffect, useRef, useState } from "react"
import { chosenSlides, firstChoice, offeredChoice, type ExportChoice } from "@/export/export-choice"
import { pagesToPrint } from "@/export/printed-slides"
import { picturesOn } from "@/editing/slide-screenshot-report"
import { pngDownload, slidePngs, type ExportProgress } from "@/export/slide-pngs"
import { saveFile } from "@/lib/save-file"
import type { LiveView } from "@/lib/doom-slice"
import { useOpenProduct } from "@/lib/open-product"

export type ExportTarget = {
  readonly name: string
  readonly live: LiveView
  readonly slides: readonly doom.NodeId[]
  readonly current: number
  readonly skipped: readonly boolean[]
  readonly assetUrl: (asset: string) => string | undefined
  readonly load?: (assets: readonly string[], stop: AbortSignal) => Promise<boolean> | undefined
}

export type ExportStart = "choosing" | "failed" | "share"

type Printing = {
  readonly view: doom.Doom
  readonly slides: readonly doom.NodeId[]
  readonly run: number
  readonly format: ExportFormat
  readonly loading?: boolean
}

type ExportFailure = "paint" | "fonts" | "capacity" | "drawings"

export type ExportFlow = {
  readonly failed: false | ExportFailure
  readonly exported: boolean
  readonly dismissExported: () => void
  readonly tryAgain: () => void
  readonly exportAgain: () => void
  readonly control: ReturnType<typeof useFlowState>
}

function useFlowState(target: ExportTarget, start: ExportStart | undefined) {
  const [open, setOpen] = useState(start === "choosing" || start === "share")
  const [tab, setTab] = useState<"share" | "export">(start === "choosing" ? "export" : "share")
  const [kept, setChoice] = useState<ExportChoice>(() => firstChoice(target.slides.length))
  const choice = offeredChoice(kept, useOpenProduct())
  const [printing, setPrinting] = useState<Printing | null>(null)
  const [progress, setProgress] = useState<ExportProgress | null>(null)
  const [failed, setFailed] = useState<ExportFlow["failed"]>(start === "failed" ? "paint" : false)
  const [exported, setExported] = useState(false)
  const runs = useRef(0)
  const started = useRef<Printing | null>(null)
  const finished = useRef<Printing | null>(null)
  const repeating = useRef(false)
  const saving = useRef<AbortController | null>(null)
  useEffect(() => () => saving.current?.abort(), [])

  function print() {
    const chosen = chosenSlides(choice, target.slides.length, target.current)
    if (chosen === null) return
    const pages = pagesToPrint(
      target.slides,
      chosen,
      target.skipped,
      choice.slides === "current" || choice.format === "pptx",
    )
    if (pages === null) return
    begin(pages, choice.format)
  }

  function printAgain() {
    const last = finished.current
    const left = last?.slides.filter((id) => target.slides.includes(id)) ?? []
    if (last === null || left.length === 0) openDialog("export")
    else {
      begin(left, last.format)
      repeating.current = true
    }
  }

  function tryAgain() {
    if (repeating.current) printAgain()
    else print()
  }

  function begin(slides: readonly doom.NodeId[], format: ExportFormat) {
    runs.current += 1
    repeating.current = false
    setFailed(false)
    setProgress(format === "png" && slides.length > 1 ? { done: 0, total: slides.length } : null)
    retryFallenFonts(document)
    const next = { view: target.live.view(), slides, run: runs.current, format }
    started.current = next
    const stop = new AbortController()
    const drawings = slides.flatMap((slide) => picturesOn(next.view, slide))
    const loading = target.load?.(drawings, stop.signal)
    if (loading !== undefined) return void loadFirst(next, loading, stop)
    setPrinting(next)
    if (format === "png") void savePng(next)
  }

  async function loadFirst(next: Printing, loading: Promise<boolean>, stop: AbortController) {
    saving.current = stop
    setPrinting({ ...next, loading: true })
    const loaded = await loading
    if (stop.signal.aborted || runs.current !== next.run) return
    if (!loaded) return fail(next.run, "drawings")
    setPrinting(next)
    if (next.format === "png") await savePng(next)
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
      const made = await slidePngs(view, named, target.assetUrl, stop.signal, (next) => {
        if (!stop.signal.aborted && runs.current === run) setProgress(next)
      })
      if (stop.signal.aborted) return
      if (typeof made === "string") {
        fail(run, made)
        return
      }
      const saved = await pngDownload(target.name, product, made, stop.signal)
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
    finished.current = started.current
    setPrinting(null)
    setProgress(null)
    setExported(true)
    if (fellBack) setFailed("fonts")
  }

  function fail(run: number, reason: ExportFailure) {
    if (runs.current !== run) return
    setPrinting(null)
    setProgress(null)
    setOpen(false)
    setFailed(reason)
  }

  function openDialog(nextTab: "share" | "export" = "share", format?: ExportFormat) {
    setTab(nextTab)
    if (format !== undefined) setChoice((was) => ({ ...was, format }))
    if (open) return
    setFailed(false)
    setChoice(firstChoice(target.slides.length, format ?? choice.format))
    setOpen(true)
  }

  return {
    target,
    open,
    tab,
    choice,
    printing,
    progress,
    failed,
    exported,
    setTab,
    setChoice,
    print,
    printAgain,
    tryAgain,
    dismissExported: () => setExported(false),
    openDialog,
    close: () => {
      saving.current?.abort()
      setPrinting(null)
      setProgress(null)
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
    tryAgain: control.tryAgain,
    exportAgain: control.printAgain,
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
