import type { AdminFigure, AdminOverview } from "@airdesign/catalog"
import {
  adminBefore,
  adminChange,
  adminCopy,
  adminConnectedNow,
  adminInAll,
  adminMoney,
  adminNow,
  adminWithTeam,
  type AdminTrend,
} from "@/copy/admin-copy"
import { cn } from "@/lib/class-names"
import { adminText } from "./admin-nav"

const fewPeople = 10
const wide = 72
const high = 28
const edge = 3

function trendOf({ value, before, people }: AdminFigure, words: (value: number) => string): AdminTrend {
  if (before === null) return { kind: "unknown" }
  if (words(value) === words(before)) return { kind: "same" }
  return people < fewPeople || before === 0
    ? { kind: "difference", by: value - before }
    : { kind: "share", by: (value - before) / before }
}

function Line({ line }: { line: readonly number[] }) {
  const top = Math.max(1, ...line)
  const points = line.map((value, at) => {
    const x = edge + (at / Math.max(1, line.length - 1)) * (wide - 2 * edge)
    return [x, high - edge - (value / top) * (high - 2 * edge)] as const
  })
  const drawn = (part: typeof points) => part.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")
  const last = points.at(-1)
  return (
    <svg
      aria-hidden="true"
      width={wide}
      height={high}
      viewBox={`0 0 ${String(wide)} ${String(high)}`}
      className="min-w-0 shrink overflow-visible text-primary"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points={drawn(points.slice(0, -1))} />
      <polyline points={drawn(points.slice(-2))} strokeDasharray="1 3" />
      {last === undefined ? null : <circle cx={last[0]} cy={last[1]} r={2} fill="currentColor" stroke="none" />}
    </svg>
  )
}

function FigureTile({
  name,
  label,
  figure,
  aside,
  words = String,
  judged = true,
}: {
  name: string
  label: string
  figure: AdminFigure
  aside: string
  words?: (value: number) => string
  judged?: boolean
}) {
  const trend = trendOf(figure, words)
  const by = "by" in trend ? trend.by : 0
  return (
    <div
      data-figure={name}
      className="min-w-0 rounded-[var(--shape-card)] border border-line bg-background px-5 py-4 max-sm:px-4"
    >
      <div className={adminText.dense}>{label}</div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <div className={adminText.figure}>{words(figure.value)}</div>
        <Line line={figure.line} />
      </div>
      <div className={cn(adminText.dense, "mt-1 tabular-nums")}>
        <span
          className={cn(
            by !== 0 && "font-medium text-foreground",
            judged && by > 0 && "text-positive-text",
            judged && by < 0 && "text-danger-text",
          )}
        >
          {adminChange(trend, words)}
        </span>
        {figure.before === null ? null : ` ${adminBefore(words(figure.before))}`}
      </div>
      <div className={cn(adminText.dense, "mt-0.5 text-quiet")}>{aside}</div>
    </div>
  )
}

export function Figures({ data }: { data: AdminOverview }) {
  const { signedUp, active, madeDecks, connected, airaCost } = data.figures
  return (
    <div className="grid grid-cols-5 gap-3 lg:max-xl:grid-cols-6 lg:max-xl:*:col-span-2 lg:max-xl:*:nth-[n+4]:col-span-3 max-lg:grid-cols-2 max-lg:*:last:col-span-2">
      <FigureTile name="signedUp" label={adminCopy.signedUp} figure={signedUp} aside={adminInAll(data.people)} />
      <FigureTile name="active" label={adminCopy.activePeople} figure={active} aside={adminCopy.editedDeck} />
      <FigureTile name="madeDecks" label={adminCopy.decksMade} figure={madeDecks} aside={adminNow(data.decks)} />
      <FigureTile
        name="connected"
        label={adminCopy.connectedAgent}
        figure={connected}
        aside={adminConnectedNow(data.connected)}
      />
      <FigureTile
        name="airaCost"
        label={adminCopy.airaCost}
        figure={airaCost}
        aside={data.hideTeam ? adminWithTeam(data.airaCostWithTeam) : adminCopy.teamCounted}
        words={adminMoney}
        judged={false}
      />
    </div>
  )
}
