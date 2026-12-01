import { useEffect, useState } from "react"
import { SparkIcon } from "@/components/ui/editor-icons"
import { airaCopy } from "@/copy/aira-copy"
import { cn } from "@/lib/class-names"
import type { AiraStep } from "@/aira/aira-loop"
import { stepLine } from "@/aira/aira-steps"

const longWaitMs = 10_000
const activityFade = "motion-safe:starting:opacity-0 motion-safe:[transition:opacity_var(--ease-micro)]"

export function AiraActivity({ steps }: { readonly steps: readonly AiraStep[] }) {
  const [slow, setSlow] = useState(false)
  const waiting = !steps.some(
    (step) => step.kind === "tool" && step.state === "working" && stepLine(step.name, step.state) !== null,
  )

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), longWaitMs)
    return () => clearTimeout(timer)
  }, [])

  if (!waiting && !slow) return null
  return (
    <div className="flex flex-col gap-1 px-4 pb-2">
      {waiting && (
        <div
          className={cn("flex min-h-6 items-center gap-1.5 text-[length:var(--type-dense)] text-quiet", activityFade)}
          data-aira-working
        >
          <span className="flex shrink-0 text-primary motion-safe:animate-pulse">
            <SparkIcon size={14} />
          </span>
          {airaCopy.waiting}
        </div>
      )}
      {slow && (
        <p className={cn("text-xs leading-relaxed text-quiet", activityFade)} data-aira-slow>
          {airaCopy.slow}
        </p>
      )}
    </div>
  )
}
