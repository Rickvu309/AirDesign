import { memo, useLayoutEffect, useMemo, useRef } from "react"
import { useChristmas } from "@/christmas/season"
import { openStage } from "./open-stage"
import { isWorking, type Scene } from "./scene"
import "./aira-stage.css"

function sameScene(before: Scene, after: Scene): boolean {
  if (
    before.mood !== after.mood ||
    before.requests !== after.requests ||
    before.opening !== after.opening ||
    before.asked !== after.asked ||
    before.rows.length !== after.rows.length
  )
    return false
  if (before.draft !== after.draft && (!isWorking(after) || after.mood === "ask")) return false
  for (let at = 0; at < before.rows.length; at += 1) {
    const prev = before.rows[at]
    const next = after.rows[at]
    if (prev?.key !== next?.key || prev?.state !== next?.state) return false
  }
  return true
}

export const AiraStage = memo(
  function AiraStage({ scene }: { readonly scene: Scene }) {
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
      if (sameScene(latest.current, scene)) return
      latest.current = scene
      stage.current?.show(scene)
    }, [scene])

    useLayoutEffect(() => {
      if (worn.current === costume) return
      worn.current = costume
      stage.current?.dress(costume)
    }, [costume])

    return <canvas ref={canvas} aria-hidden="true" data-aira-stage />
  },
  (before, after) => sameScene(before.scene, after.scene),
)
