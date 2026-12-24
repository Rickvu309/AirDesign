import { useEffect, useRef, useSyncExternalStore } from "react"
import { Button } from "@/components/ui/button"
import { christmasCopy } from "@/copy/christmas-copy"
import { sledgePicture, type OpenSledge } from "./season"

const roomy = "(width >= 768px) and (height >= 830px)"
const watchRoom = (changed: () => void) => {
  const room = window.matchMedia(roomy)
  room.addEventListener("change", changed)
  return () => room.removeEventListener("change", changed)
}
export const useSledgeRoom = () =>
  useSyncExternalStore(
    watchRoom,
    () => window.matchMedia(roomy).matches,
    () => false,
  )

export function Sledge({ open }: { readonly open: OpenSledge }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<ReturnType<OpenSledge>>(undefined)
  useEffect(() => {
    const quiet = window.matchMedia("(prefers-reduced-motion: reduce)")
    scene.current = open(canvas.current!, () => quiet.matches)
    const settle = () => scene.current?.settle()
    quiet.addEventListener("change", settle)
    return () => {
      quiet.removeEventListener("change", settle)
      scene.current?.close()
    }
  }, [open])
  const { width, height, presentX } = sledgePicture
  return (
    <>
      <canvas ref={canvas} aria-hidden="true" style={{ width, height }} />
      <Button
        variant="slide-card"
        size="bare"
        data-christmas-present
        aria-label={christmasCopy.openPresent}
        style={{ left: presentX }}
        onClick={() => scene.current?.openPresent()}
      />
    </>
  )
}
