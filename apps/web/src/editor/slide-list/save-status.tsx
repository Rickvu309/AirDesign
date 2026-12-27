import { CircleAlert, CloudOff } from "lucide-react"
import { useEffect, useState } from "react"
import { saveWords, useSaveStatus, type SaveSource, type SaveStatus } from "@/editing/save-shown"
import { cn } from "@/lib/class-names"

const savingDelayMs = 3_000

function useStuckSaving(status: SaveStatus): boolean {
  const [stuck, setStuck] = useState(false)
  useEffect(() => {
    if (status !== "saving") return
    const timer = setTimeout(() => setStuck(true), savingDelayMs)
    return () => {
      clearTimeout(timer)
      setStuck(false)
    }
  }, [status])
  return status === "saving" && stuck
}

function StatusIcon({ status }: { readonly status: Exclude<SaveStatus, "saved"> }) {
  if (status === "saving")
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="size-3.5 shrink-0 motion-safe:animate-spin"
      >
        <path d="M21 12a9 9 0 1 1-6.219-8.56" />
      </svg>
    )
  if (status === "unsaved") return <CircleAlert aria-hidden="true" className="size-3.5 shrink-0" />
  return <CloudOff aria-hidden="true" className="size-3.5 shrink-0" />
}

function SaveStatusLine({ status, className }: { readonly status: SaveStatus; readonly className?: string }) {
  const stuckSaving = useStuckSaving(status)
  if (status === "saved" || (status === "saving" && !stuckSaving)) {
    return (
      <span role="status" data-save-status={status} className="sr-only">
        {saveWords[status]}
      </span>
    )
  }
  return (
    <span
      role="status"
      data-save-status={status}
      title={saveWords[status]}
      className={cn(
        "inline-flex h-6 max-w-full min-w-0 items-center gap-1.5 rounded-full border px-2 text-[length:var(--type-caption)] leading-4 font-medium",
        status === "unsaved"
          ? "border-danger-text/30 bg-background text-danger-text"
          : "border-line bg-muted text-quiet",
        className,
      )}
    >
      <StatusIcon status={status} />
      <span className="truncate">{saveWords[status]}</span>
    </span>
  )
}

export function LiveSaveStatus({ source, className }: { readonly source: SaveSource; readonly className?: string }) {
  return <SaveStatusLine status={useSaveStatus(source)} {...(className === undefined ? {} : { className })} />
}
