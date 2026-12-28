import { useRef, type PointerEvent } from "react"
import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { undoCopy } from "@/copy/undo-copy"

type HistoryKind = "undo" | "redo"

function liftedOn(event: PointerEvent<HTMLButtonElement>): boolean {
  const box = event.currentTarget.getBoundingClientRect()
  return (
    event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom
  )
}

export function HistoryButtons({
  onHistory,
  className,
}: {
  readonly onHistory: (kind: HistoryKind) => void
  readonly className?: string
}) {
  const finger = useRef<number | null>(null)
  const turnedOnLift = useRef(false)
  return (["undo", "redo"] as const).map((kind) => (
    <Button
      key={kind}
      variant="ghost"
      size="icon"
      aria-label={undoCopy[kind]}
      className={className}
      data-keeps-typing
      onPointerDown={(event) => {
        event.preventDefault()
        turnedOnLift.current = false
        finger.current = event.pointerType === "mouse" ? null : event.pointerId
      }}
      onPointerUp={(event) => {
        const lifted = finger.current === event.pointerId && liftedOn(event)
        finger.current = null
        if (!lifted) return
        turnedOnLift.current = true
        onHistory(kind)
      }}
      onPointerCancel={() => {
        finger.current = null
      }}
      onClick={(event) => {
        const tapped = turnedOnLift.current && event.detail > 0
        turnedOnLift.current = false
        if (!tapped) onHistory(kind)
      }}
    >
      <EditorIcon name={kind} />
    </Button>
  ))
}
