import { useRef, useState, type ClipboardEvent, type DragEvent } from "react"

export function useAiraFileDrop(ready: boolean, attach: (files: readonly File[]) => Promise<void>) {
  const [dropping, setDropping] = useState(false)
  const dragDepth = useRef(0)
  return {
    dropping,
    transfer: {
      onDragEnter(event: DragEvent<HTMLDivElement>) {
        if (!event.dataTransfer.types.includes("Files")) return
        dragDepth.current += 1
        if (ready) setDropping(true)
      },
      onDragLeave(event: DragEvent<HTMLDivElement>) {
        if (!event.dataTransfer.types.includes("Files")) return
        dragDepth.current = Math.max(0, dragDepth.current - 1)
        if (dragDepth.current === 0) setDropping(false)
      },
      onDragOver(event: DragEvent<HTMLDivElement>) {
        if (!event.dataTransfer.types.includes("Files")) return
        event.preventDefault()
        event.dataTransfer.dropEffect = ready ? "copy" : "none"
      },
      onDrop(event: DragEvent<HTMLDivElement>) {
        if (event.dataTransfer.files.length === 0) return
        event.preventDefault()
        event.stopPropagation()
        dragDepth.current = 0
        setDropping(false)
        void attach(Array.from(event.dataTransfer.files))
      },
      onPaste(event: ClipboardEvent<HTMLDivElement>) {
        const pasted = Array.from(event.clipboardData.files)
        if (pasted.length === 0) return
        event.preventDefault()
        event.stopPropagation()
        void attach(pasted)
      },
    },
  }
}
