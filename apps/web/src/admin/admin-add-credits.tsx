import { mostAddedCents, noteLength } from "@airdesign/catalog"
import { useEffect, useEffectEvent, useId, useState } from "react"
import { Button } from "@/components/ui/button"
import { ConfirmationDialog } from "@/components/ui/dialog"
import { ConfirmationDrawer } from "@/components/ui/drawer"
import { Input } from "@/components/ui/input"
import {
  adminAddButton,
  adminAddDetail,
  adminAddFor,
  adminAmountLimit,
  adminAmountWrong,
  adminCopy,
  adminNoteFor,
  adminNoteHint,
  adminPreset,
  adminTheySee,
} from "@/copy/admin-copy"
import { creditAmount } from "@/copy/credits-copy"
import { cn } from "@/lib/class-names"
import { centsField, creditNote, creditPresets, readCents } from "./admin-credit-amount"
import { adminText } from "./admin-nav"
import { usePhone } from "./admin-phone-size"

export type AddCreditsAsk = { readonly cents: number; readonly note: string | undefined }

export function AddCreditsDialog({
  name,
  email,
  balance,
  start = { amount: centsField(creditPresets[1]), note: "" },
  problem,
  busy,
  leaving = false,
  onAdd,
  onClose,
}: {
  name: string
  email: string
  balance: number
  start?: { amount: string; note: string }
  problem: string
  busy: boolean
  leaving?: boolean
  onAdd: (ask: AddCreditsAsk) => void
  onClose: () => void
}) {
  const [amount, setAmount] = useState(start.amount)
  const [note, setNote] = useState(start.note)
  const ids = useId()
  const cents = readCents(amount)
  const wrong = amount.trim() !== "" && cents === undefined
  const phone = usePhone()
  const close = useEffectEvent(onClose)
  useEffect(() => {
    if (leaving && !phone) close()
  }, [leaving, phone])
  const ask = {
    title: adminAddFor(name),
    body: adminAddDetail(email, balance),
    action: busy ? adminCopy.adding : adminAddButton(cents),
    busy,
    ready: cents !== undefined,
    onCancel: onClose,
    onConfirm: () => {
      if (cents !== undefined && !busy) onAdd({ cents, note: creditNote(note) })
    },
  }
  const form = (
    <>
      <fieldset className="mt-5">
        <legend className={cn(adminText.body, "font-medium")}>{adminCopy.amount}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {creditPresets.map((preset) => (
            <Button
              key={preset}
              type="button"
              variant="chip"
              size="choice-wide"
              aria-pressed={cents === preset}
              className="max-md:h-11 max-md:flex-1"
              onClick={() => setAmount(centsField(preset))}
            >
              {adminPreset(preset)}
            </Button>
          ))}
          <Input
            variant="field"
            type="text"
            inputMode="decimal"
            enterKeyHint="done"
            aria-label={adminCopy.customAmount}
            aria-invalid={wrong || undefined}
            aria-describedby={`${ids}-limit`}
            className="min-w-24 flex-1 max-md:h-11 max-md:basis-full"
            value={amount}
            onChange={(event) => setAmount(event.currentTarget.value)}
          />
        </div>
        <p id={`${ids}-limit`} className={cn(adminText.dense, "mt-2", wrong && "text-danger-text")}>
          {wrong ? adminAmountWrong(mostAddedCents) : adminAmountLimit(mostAddedCents)}
        </p>
      </fieldset>
      <label htmlFor={`${ids}-note`} className={cn(adminText.body, "mt-5 block font-medium")}>
        {adminNoteFor(name)} <span className="font-normal text-muted-foreground">{adminCopy.optional}</span>
      </label>
      <Input
        id={`${ids}-note`}
        variant="field"
        type="text"
        maxLength={noteLength}
        aria-describedby={`${ids}-note-hint`}
        className="mt-2 w-full max-md:h-11"
        enterKeyHint="done"
        value={note}
        onChange={(event) => setNote(event.currentTarget.value)}
      />
      <p id={`${ids}-note-hint`} className={cn(adminText.dense, "mt-2")}>
        {adminNoteHint(name)}
      </p>
      <div className="mt-5 flex items-center justify-between gap-3 rounded-[var(--shape-card)] bg-canvas px-4 py-3">
        <span className={adminText.body}>{adminCopy.balanceAfter}</span>
        <span className="text-[length:var(--type-body)] leading-5 tabular-nums">
          <span className="text-muted-foreground">{creditAmount(balance)}</span>
          <span aria-hidden="true" className="px-1.5 text-muted-foreground">
            →
          </span>
          <span className="font-semibold text-foreground">{creditAmount(balance + (cents ?? 0))}</span>
        </span>
      </div>
      <p className={cn(adminText.dense, "mt-4")}>{adminTheySee(name)}</p>
      {problem === "" ? null : (
        <p role="alert" className={cn(adminText.dense, "mt-3 text-danger-text")}>
          {problem}
        </p>
      )}
    </>
  )
  return phone ? (
    <ConfirmationDrawer {...ask} leaving={leaving}>
      {form}
    </ConfirmationDrawer>
  ) : (
    <ConfirmationDialog {...ask} className="w-110">
      {form}
    </ConfirmationDialog>
  )
}
