import type { Credits } from "@airdesign/catalog"
import { creditChange, creditDate, creditsCopy } from "@/copy/credits-copy"
import { cn } from "@/lib/class-names"

type CreditEntry = Credits["history"][number]

function entryTitle(entry: CreditEntry): string {
  if (entry.kind === "added") return creditsCopy.addedEntry
  if (entry.kind === "taken back") return creditsCopy.takenBackEntry
  return creditsCopy.resetEntry
}

export function CreditsHistory({ history }: { history: readonly CreditEntry[] }) {
  if (history.length === 0)
    return <p className="text-[length:var(--type-dense)] text-muted-foreground">{creditsCopy.emptyHistory}</p>
  return (
    <>
      <ul>
        {history.map((entry) => (
          <li
            key={entry.id}
            className="flex items-start gap-4 border-b border-line py-2.5 text-[length:var(--type-dense)] last:border-b-0 max-sm:flex-wrap"
          >
            <span
              className={cn(
                "w-16 shrink-0 font-medium tabular-nums",
                entry.cents > 0 ? "text-positive-text" : "text-foreground",
              )}
            >
              {creditChange(entry.cents)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-foreground">{entryTitle(entry)}</div>
              {entry.kind === "added" && entry.note !== undefined ? (
                <p className="mt-0.5 text-muted-foreground [overflow-wrap:anywhere]">{`“${entry.note}”`}</p>
              ) : null}
            </div>
            <time dateTime={entry.at} className="shrink-0 text-muted-foreground">
              {creditDate(entry.at)}
            </time>
          </li>
        ))}
      </ul>
      {history.length >= 100 ? (
        <p className="mt-3 text-[length:var(--type-caption)] text-muted-foreground">{creditsCopy.historyLimit}</p>
      ) : null}
    </>
  )
}
