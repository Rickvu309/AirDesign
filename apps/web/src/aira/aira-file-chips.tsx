import { FileText, Image, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { airaCopy } from "@/copy/aira-copy"
import { cn } from "@/lib/class-names"
import type { AttachmentDetails } from "@/aira/aira-attachments"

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
        const Icon = kind === "image" ? Image : FileText
        return (
          <li
            key={index}
            className="flex max-w-full min-w-0 items-center gap-2 rounded-lg border border-line bg-white py-1.5 pr-2 pl-2 text-foreground"
          >
            <Icon size={14} className="shrink-0 text-quiet" aria-hidden="true" />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate text-xs leading-tight font-medium" title={name}>
                {name}
              </span>
              <span className="text-[length:var(--type-caption)] leading-none whitespace-nowrap text-quiet">
                {fileSize(bytes)}
              </span>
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
