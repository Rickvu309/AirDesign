import { useEffect } from "react"
import { toast } from "@/components/ui/toast"
import { filmCopy } from "@/copy/film-copy"
import { composing, typing } from "@/lib/composing"
import { arrowOf, gestureFor } from "@/lib/gestures"
import { editorOwnsKey, useCanvasKeys } from "../grid/index"

const nowhere = () => undefined

type Keys = Omit<
  Parameters<typeof useCanvasKeys>[0],
  "onTool" | "onZoom" | "onSpace" | "onActions" | "cropping" | "onCropEnd"
>

export function TouchKeys({
  travels,
  onHold,
  ...keys
}: Keys & { readonly travels: boolean; readonly onHold: (held: boolean) => void }) {
  useEffect(() => {
    onHold(true)
    return () => onHold(false)
  }, [onHold])
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const onButton = event.target instanceof Element && event.target.closest("button, a") !== null
      if (onButton && gestureFor(event, "element") === "edit-text") event.stopImmediatePropagation()
    }
    window.addEventListener("keydown", down)
    return () => window.removeEventListener("keydown", down)
  }, [])
  useEffect(() => {
    if (!travels) return
    const down = (event: KeyboardEvent) => {
      if (arrowOf(event.key) === null || composing(event) || typing(event.target) || !editorOwnsKey(event)) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) toast.refusal(filmCopy.touch.travels)
    }
    window.addEventListener("keydown", down, { capture: true })
    return () => window.removeEventListener("keydown", down, { capture: true })
  }, [travels])
  useCanvasKeys({
    ...keys,
    onTool: nowhere,
    onZoom: nowhere,
    onSpace: nowhere,
    onActions: nowhere,
    cropping: false,
    onCropEnd: nowhere,
  })
  return null
}
