import { type DragEvent, useRef, useState } from "react"

const holdsFiles = (event: DragEvent) =>
  event.dataTransfer.types.includes("Files") &&
  !(event.target instanceof Element && event.target.closest("[data-aira-panel]") !== null)

export function usePhotoDrop(onFiles: ((files: readonly File[]) => void) | null) {
  const [over, setOver] = useState(false)
  const [sound, setSound] = useState(false)
  const depth = useRef(0)
  return {
    over: over && onFiles !== null,
    sound,
    drop: {
      onDragEnter: (event: DragEvent) => {
        if (!holdsFiles(event)) return
        depth.current += 1
        const items = [...event.dataTransfer.items]
        setSound(items.length === 1 && items[0]!.type.startsWith("audio/"))
        setOver(true)
      },
      onDragLeave: (event: DragEvent) => {
        if (!holdsFiles(event)) return
        depth.current = Math.max(0, depth.current - 1)
        if (depth.current === 0) setOver(false)
      },
      onDragOver: (event: DragEvent) => {
        if (!holdsFiles(event)) return
        event.preventDefault()
        event.dataTransfer.dropEffect = onFiles === null ? "none" : "copy"
      },
      onDrop: (event: DragEvent) => {
        if (!holdsFiles(event)) return
        event.preventDefault()
        depth.current = 0
        setOver(false)
        onFiles?.([...event.dataTransfer.files])
      },
    },
  }
}
