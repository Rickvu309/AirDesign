import { FileText, Image, Music, Video, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { airaCopy } from "@/copy/aira-copy"
import { cn } from "@/lib/class-names"
import type { AttachmentDetails } from "@/aira/aira-attachments"
import { isRecording } from "@/aira/use-brought-files"
import { isSong } from "@/lib/song-file"

const sizeNumber = new Intl.NumberFormat("en", { maximumFractionDigits: 1 })

function fileSize(bytes: number): string {
  if (bytes < 1000) return `${sizeNumber.format(bytes)} B`
  if (bytes < 1_000_000) return `${sizeNumber.format(bytes / 1000)} kB`
  return `${sizeNumber.format(bytes / 1_000_000)} MB`
}

export function AiraFileChips({
  files,
  className,
  onRemove,
  disabled,
}: {
  files: readonly AttachmentDetails[]
  className?: string
  onRemove?: (index: number) => void
  disabled?: boolean
}) {
  if (files.length === 0) return null
  return (
    <ul aria-label={airaCopy.attachedFiles} className={cn("flex max-w-full flex-wrap gap-1.5", className)}>
      {files.map(({ name, bytes, kind }, index) => {
        const Icon =
          kind === "image"
            ? Image
            : isRecording({ type: "", name })
              ? Video
              : isSong({ type: "", name })
                ? Music
                : FileText
        return (
          <li
            key={index}
            className={cn(
              "flex h-7 max-w-full min-w-0 items-center gap-1.5 rounded-md border border-line bg-white pl-2 text-foreground",
              onRemove === undefined ? "pr-2" : "pr-1",
            )}
          >
            <Icon size={14} className="shrink-0 text-quiet" aria-hidden="true" />
            <span className="flex min-w-0 items-baseline gap-1.5">
              <span className="max-w-40 truncate text-xs font-medium" title={name}>
                {name}
              </span>
              <span className="text-[length:var(--type-caption)] whitespace-nowrap text-quiet">{fileSize(bytes)}</span>
            </span>
            {onRemove === undefined ? null : (
              <Button
                type="button"
                variant="ghost-line"
                size="icon-xs"
                aria-label={airaCopy.removeFile(name)}
                disabled={disabled}
                onClick={() => onRemove(index)}
              >
                <X aria-hidden="true" />
              </Button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
