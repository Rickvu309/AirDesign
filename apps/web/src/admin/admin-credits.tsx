import type { AdminCreditEntry, AdminCredits, AdminPersonView } from "@airdesign/catalog"
import { useRef, useState } from "react"
import { ActionPill } from "@/components/ui/action-pill"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import {
  adminAdded,
  adminAddedBy,
  adminCopy,
  adminCreditLeft,
  adminSpentOf,
  adminTakenBackBy,
  adminTheySee,
  adminWhen,
} from "@/copy/admin-copy"
import { creditAmount, creditChange } from "@/copy/credits-copy"
import { cn } from "@/lib/class-names"
import { AddCreditsDialog, type AddCreditsAsk } from "./admin-add-credits"
import type { AdminCreditDesk, AdminCreditResult } from "./admin-load"
import { adminRow, adminText, displayName } from "./admin-nav"
import { AdminPanel, AdminQuiet } from "./admin-parts"

function trouble(result: AdminCreditResult): string {
  if (result.kind === "refused") return result.refusal === "spent" ? adminCopy.spent : adminCopy.entryGone
  return adminCopy.creditFailed
}

export function showAdded(cents: number, name: string, undo: () => void) {
  return toast.notice((_, close) => (
    <ActionPill
      text={adminAdded(cents, name)}
      action={adminCopy.undo}
      onAct={() => {
        close()
        undo()
      }}
      onClose={close}
    />
  ))
}

function entryTitle(entry: AdminCreditEntry): string {
  if (entry.kind === "added") return adminAddedBy(entry.by)
  if (entry.kind === "taken back") return adminTakenBackBy(entry.by)
  return adminCopy.usageReset
}

function entryDetail(entry: AdminCreditEntry): string {
  const parts = [adminWhen(entry.at)]
  if (entry.kind === "added" && entry.note !== undefined) parts.push(`“${entry.note}”`)
  if (entry.kind === "added" && entry.left > 0 && entry.left < entry.cents) parts.push(adminCreditLeft(entry.left))
  return parts.join(", ")
}

function History({
  history,
  taking,
  onTakeBack,
}: {
  history: readonly AdminCreditEntry[]
  taking: string | null
  onTakeBack: ((entry: string) => void) | undefined
}) {
  if (history.length === 0) return <AdminQuiet>{adminCopy.noCreditHistory}</AdminQuiet>
  return (
    <ul>
      {history.map((entry) => (
        <li key={entry.id} className={cn(adminRow, "justify-start gap-3")}>
          <span
            className={cn(
              "w-16 shrink-0 text-[length:var(--type-body)] leading-5 font-medium tabular-nums",
              entry.cents > 0 ? "text-positive-text" : "text-foreground",
            )}
          >
            {creditChange(entry.cents)}
          </span>
          <div className="min-w-0 flex-1">
            <div className={cn(adminText.body, "[overflow-wrap:anywhere]")}>{entryTitle(entry)}</div>
            <div className={cn(adminText.dense, "[overflow-wrap:anywhere]")}>{entryDetail(entry)}</div>
          </div>
          {entry.kind === "added" && entry.left > 0 && onTakeBack !== undefined ? (
            <Button
              type="button"
              variant="link"
              size="bare"
              className="max-md:-my-3 max-md:h-11"
              disabled={taking !== null}
              onClick={() => onTakeBack(entry.id)}
            >
              {taking === entry.id ? adminCopy.takingBack : adminCopy.takeBack}
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  )
}

export function AdminCreditsPanel({ data, desk }: { data: AdminPersonView; desk: AdminCreditDesk | undefined }) {
  const name = displayName(data.person)
  const email = data.person.email
  const [money, setMoney] = useState<AdminCredits>({ credits: data.credits, creditHistory: data.creditHistory })
  const [leaving, setLeaving] = useState(false)
  const [adding, setAdding] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState("")
  const [taking, setTaking] = useState<string | null>(null)
  const working = useRef(false)
  const percent = data.week.allowed === 0 ? 0 : Math.min(100, (data.week.spent / data.week.allowed) * 100)

  async function takeBack(entry: string, once: string) {
    if (desk === undefined || working.current) return
    working.current = true
    setTaking(entry)
    setProblem("")
    const result = await desk.takeBack({ email, entry, once })
    working.current = false
    setTaking(null)
    if (result.kind === "done") setMoney(result)
    else setProblem(trouble(result))
  }

  async function add(ask: AddCreditsAsk) {
    if (desk === undefined || adding === null || working.current) return
    working.current = true
    setBusy(true)
    setProblem("")
    const result = await desk.addCredits({
      email,
      cents: ask.cents,
      once: adding,
      ...(ask.note === undefined ? {} : { note: ask.note }),
    })
    working.current = false
    setBusy(false)
    if (result.kind !== "done") return setProblem(trouble(result))
    setMoney(result)
    setLeaving(true)
    const entry = result.creditHistory.find((each) => each.kind === "added")
    if (entry === undefined) return
    const undo = desk.once()
    showAdded(ask.cents, name, () => void takeBack(entry.id, undo))
  }

  return (
    <AdminPanel
      title={adminCopy.credits}

      action={
        desk === undefined ? null : (
          <Button
            type="button"
            size="sm"
            className="max-md:h-11"
            onClick={() => {
              setProblem("")
              setLeaving(false)
              setAdding(desk.once())
            }}
          >
            {adminCopy.addCredits}
          </Button>
        )
      }
    >
      <div className={adminText.figure}>{creditAmount(money.credits)}</div>
      <div className={adminText.dense}>{adminCopy.balance}</div>
      <div className="mt-4 mb-1.5 flex justify-between gap-3">
        <span className={adminText.body}>{adminCopy.airaWeek}</span>
        <span className={cn(adminText.dense, "tabular-nums")}>{adminSpentOf(data.week.spent, data.week.allowed)}</span>
      </div>
      <div
        role="meter"
        aria-label={adminCopy.airaWeek}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
        className="h-2 rounded-sm bg-line"
      >
        <div
          className={cn("h-2 rounded-sm", percent >= 100 ? "bg-destructive" : "bg-primary")}
          style={{ width: `${percent}%` }}
        />
      </div>
      <div className="mt-4 border-t border-line pt-3">
        <History
          history={money.creditHistory}
          taking={taking}
          onTakeBack={desk === undefined ? undefined : (entry) => void takeBack(entry, desk.once())}
        />
      </div>
      {problem !== "" && adding === null ? (
        <p role="alert" className={cn(adminText.dense, "mt-3 text-danger-text")}>
          {problem}
        </p>
      ) : null}
      <p className={cn(adminText.dense, "mt-3")}>{adminTheySee(name)}</p>
      {adding === null ? null : (
        <AddCreditsDialog
          name={name}
          email={email}
          balance={money.credits}
          problem={problem}
          busy={busy}
          leaving={leaving}
          onAdd={(ask) => void add(ask)}
          onClose={() => {
            setProblem("")
            setAdding(null)
          }}
        />
      )}
    </AdminPanel>
  )
}
