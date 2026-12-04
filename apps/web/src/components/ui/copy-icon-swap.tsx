import { Check, Link2 } from "lucide-react"
import { cn } from "@/lib/class-names"

const iconLayer =
  "[grid-area:1/1] transition-[opacity,filter,scale] duration-300 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:scale-100 motion-reduce:blur-none"

export function CopyIconSwap({
  copied,
  positiveCheck = false,
}: {
  readonly copied: boolean
  readonly positiveCheck?: boolean
}) {
  return (
    <span className="grid size-3.5 shrink-0 place-items-center" aria-hidden="true">
      <Link2
        className={cn(
          iconLayer,
          "size-3.5",
          copied ? "scale-[0.25] opacity-0 blur-xs" : "scale-100 opacity-100 blur-none",
        )}
      />
      <Check
        className={cn(
          iconLayer,
          "size-3.5",
          positiveCheck && "text-positive",
          copied ? "scale-100 opacity-100 blur-none" : "scale-[0.25] opacity-0 blur-xs",
        )}
      />
    </span>
  )
}
