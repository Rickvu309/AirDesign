import { useLayoutEffect, useMemo, useRef } from "react"
import { useChristmas } from "@/christmas/season"
import { openStage } from "./open-stage"
import type { Scene } from "./scene"
import "./aira-stage.css"

export function AiraStage({ scene }: { readonly scene: Scene }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<ReturnType<typeof openStage>>(undefined)
  const latest = useRef(scene)
  const { dressing } = useChristmas()
  const costume = useMemo(() => dressing?.makeCostume(), [dressing])
  const worn = useRef(costume)

  useLayoutEffect(() => {
    const element = canvas.current
    const panel = element?.parentElement
    if (!element || !panel || typeof ResizeObserver === "undefined") return
    const quiet = window.matchMedia?.("(prefers-reduced-motion: reduce)")
    const fit = () => {
      if (stage.current !== undefined) stage.current.measure()
      else if (panel.getBoundingClientRect().width > 0) {
        stage.current = openStage(element, panel, latest.current, () => quiet?.matches === true)
        if (worn.current !== undefined) stage.current?.dress(worn.current)
      }
    }
    fit()
    const watcher = new ResizeObserver(fit)
    watcher.observe(panel)
    const box = panel.querySelector("[data-slot='prompt-input']")
    if (box !== null) watcher.observe(box)
    const settle = () => stage.current?.settle()
    quiet?.addEventListener("change", settle)
    return () => {
      quiet?.removeEventListener("change", settle)
      watcher.disconnect()
      stage.current?.close()
      stage.current = undefined
    }
  }, [])

  useLayoutEffect(() => {
    latest.current = scene
    stage.current?.show(scene)
  })

  useLayoutEffect(() => {
    if (worn.current === costume) return
    worn.current = costume
    stage.current?.dress(costume)
  }, [costume])

  return <canvas ref={canvas} aria-hidden="true" data-aira-stage />
}
