import type * as doom from "@airdesign/doom"
import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { photoCopy } from "@/copy/photo-copy"
import { cn } from "@/lib/class-names"
import type { PhotoJob } from "./photo-desk"
import type { Box } from "./use-photo-place"

const quietFor = 900
const usual = { cutOut: 15, erase: 10 } as const
const longest = 20
const radius = 6.5
const around = 2 * Math.PI * radius

export const isSlow = (part: PhotoJob["part"]): part is keyof typeof usual => part === "cutOut" || part === "erase"

export function chipWords(part: PhotoJob["part"], seconds: number): string {
  const doing = photoCopy.doing[part]
  if (!isSlow(part)) return doing
  const left = usual[part] - seconds
  if (left > 5) return photoCopy.about(doing, Math.ceil(left / 5) * 5)
  return left > -longest ? photoCopy.almost(doing) : photoCopy.still(doing)
}

function useSeconds(started: number, clock: () => number): number {
  const [now, setNow] = useState(clock)
  useEffect(() => {
    const timer = setInterval(() => setNow(clock()), quietFor)
    return () => clearInterval(timer)
  }, [clock])
  return Math.max(0, (now - started) / 1000)
}

export function chippedJobs(jobs: readonly PhotoJob[]): readonly PhotoJob[] {
  const byNode = new Map<doom.NodeId, PhotoJob>()
  for (const job of jobs) {
    const held = byNode.get(job.node)
    if (held === undefined || (isSlow(job.part) && !isSlow(held.part))) byNode.set(job.node, job)
  }
  return [...byNode.values()]
}

const chip =
  "absolute flex h-8 -translate-x-1/2 items-center rounded-full bg-menu-dark text-xs font-medium whitespace-nowrap text-white tabular-nums shadow-[0_8px_24px_var(--black-20)]"

export function PhotoChip({
  job,
  photo,
  finger,
  onCancel,
  now = Date.now,
}: {
  readonly job: PhotoJob
  readonly photo: Box
  readonly finger: boolean
  readonly onCancel: () => void
  readonly now?: () => number
}) {
  const seconds = useSeconds(job.started, now)
  if (!isSlow(job.part) && seconds * 1000 < quietFor) return null
  const share = isSlow(job.part) ? 0.95 * (1 - Math.exp((-1.6 * seconds) / usual[job.part])) : 0.3
  return (
    <div
      data-photo-chip={job.part}
      className={cn(chip, "photo-bar-in pointer-events-auto gap-2 pr-1 pl-2.5", finger ? "h-11 pr-1.5 pl-3.5" : null)}
      style={{ left: photo.left + photo.width / 2, top: photo.top + photo.height - (finger ? 54 : 42) }}
    >
      <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 -rotate-90" fill="none" strokeWidth={2.25}>
        <circle cx={8} cy={8} r={radius} stroke="var(--white-35)" />
        <circle
          cx={8}
          cy={8}
          r={radius}
          stroke="var(--background)"
          strokeLinecap="round"
          className="photo-ring"
          strokeDasharray={`${String(share * around)} ${String(around)}`}
        />
      </svg>
      <span className={photo.width < 232 && !finger ? "sr-only" : undefined}>{chipWords(job.part, seconds)}</span>
      <Button type="button" variant="stage" size={finger ? "photo-chip-touch" : "photo-chip"} onClick={onCancel}>
        {photoCopy.cancel}
      </Button>
    </div>
  )
}

export function OriginalTag({ photo }: { readonly photo: Box }) {
  return (
    <div
      data-photo-original=""
      className={cn(chip, "h-6 px-2.5")}
      style={{ left: photo.left + photo.width / 2, top: photo.top + 10 }}
    >
      {photoCopy.showingOriginal}
    </div>
  )
}
