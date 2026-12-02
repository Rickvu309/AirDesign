import { undoStaysNote } from "@airdesign/catalog"
import { agentRunsCopy } from "@/copy/agent-runs-copy"
import { cn } from "@/lib/class-names"
import { servedFontAlias } from "@airdesign/fonts"
import { fontsFor } from "@airdesign/render"
import { useEffect, type ReactNode } from "react"
import { Button, buttonVariants } from "@/components/ui/button"
import { PopoverContent } from "@/components/ui/popover"
import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtHeader,
  ChainOfThoughtLine,
  ChainOfThoughtStep,
  type StepStatus,
} from "@/components/ai-elements/chain-of-thought"
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message"
import { airaFontIssue, airaFontRequest, airaCopy, airaLimitBodyOn } from "@/copy/aira-copy"
import { productCopy, usageResetsOn } from "@/copy/product-copy"
import { usageCopy } from "@/copy/usage-copy"
import { surfaceShadow } from "@/components/ui/shadows"
import { EditorIcon } from "@/components/ui/editor-icons"
import type { AiraEnd, AiraExchange, AiraStep, ToolState } from "@/aira/aira-loop"
import { AiraActivity, type Activity } from "@/aira/aira-activity"
import { replyPieces, type ReplyPiece } from "@/aira/aira-steps"
import { resetsWhen, usagePercent } from "@/aira/aira-usage"
import type { WeekUsage } from "@/aira/aira-wire"
import { settingsPaths } from "@/account/settings-paths"
import type { AttachmentDetails } from "@/aira/aira-attachments"
import { AiraFileChips } from "@/aira/aira-file-chips"

type Segment =
  | { readonly from: "user"; readonly text: string; readonly files?: readonly AttachmentDetails[] | undefined }
  | { readonly from: "assistant"; readonly steps: readonly AiraStep[] }

const cardClass =
  "flex flex-col gap-3 rounded-xl bg-white p-3.5 shadow-[0px_0px_0px_1px_var(--line),0px_1px_2px_var(--black-5)]"
const cardTitle = "text-[length:var(--type-dense)] leading-ui-tight font-semibold text-foreground"
const cardBody = "text-[length:var(--type-dense)] leading-[1.5] text-quiet"
const interrupted: Partial<Record<AiraEnd, { readonly title: string; readonly hint: string }>> = airaCopy.interrupted

function segments(exchange: AiraExchange): Segment[] {
  const found: Segment[] = [{ from: "user", text: exchange.asked, files: exchange.files }]
  for (const step of exchange.steps) {
    const last = found.at(-1)
    if (step.kind === "added") found.push({ from: "user", text: step.text })
    else if (last?.from === "assistant") found[found.length - 1] = { from: "assistant", steps: [...last.steps, step] }
    else found.push({ from: "assistant", steps: [step] })
  }
  return found
}

export function Asked({ text, files = [] }: { text: string; files?: readonly AttachmentDetails[] | undefined }) {
  return (
    <Message from="user">
      <AiraFileChips files={files} className="justify-end" />
      {text === "" ? null : (
        <MessageContent className="rounded-[var(--shape-dialog)] bg-line px-3.5 py-2.5 leading-[1.5] break-words whitespace-pre-wrap">
          {text}
        </MessageContent>
      )}
    </Message>
  )
}

const statusOf: Readonly<Record<ToolState, StepStatus | undefined>> = {
  working: "running",
  done: undefined,
  refused: "error",
  stopped: "stopped",
}

const reasonFonts = [
  { script: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u, font: "Noto Sans JP" },
  { script: /\p{Script=Arabic}/u, font: "Noto Sans Arabic" },
] as const

function StepReason({ text, className }: { readonly text: string; readonly className?: string }) {
  const names = reasonFonts.filter(({ script }) => script.test(text)).map(({ font }) => font)
  useEffect(() => {
    const loader = fontsFor(document)
    for (const name of names) void loader?.load(name)
  }, [text])
  const fontFamily =
    names.length === 0
      ? undefined
      : ['"Inter Variable"', ...names.map((name) => `"${servedFontAlias(name)}"`), "sans-serif"].join(", ")
  return (
    <p
      data-step-reason
      className={cn("text-xs leading-[1.5] [overflow-wrap:anywhere] text-muted-foreground", className ?? "pl-4.5")}
      style={{ fontFamily }}
    >
      {text}
    </p>
  )
}

function StepsRow({
  row,
  activeTool,
}: {
  row: Extract<ReplyPiece, { kind: "steps" }>
  activeTool: string | undefined
}) {
  return (
    <div className="flex flex-col">
      <StepsLine row={row} activeTool={activeTool} />
      {row.reasons.map((reason) => (
        <StepReason key={reason} text={reason} />
      ))}
    </div>
  )
}

function StepsLine({
  row,
  activeTool,
}: {
  row: Extract<ReplyPiece, { kind: "steps" }>
  activeTool: string | undefined
}) {
  if (row.lines.length === 1) {
    const queued = row.state === "working" && row.lines[0]?.id !== activeTool
    return (
      <ChainOfThoughtLine
        data-tool-state={queued ? "queued" : row.state}
        status={queued ? "queued" : statusOf[row.state]}
      >
        {row.title}
      </ChainOfThoughtLine>
    )
  }
  return (
    <ChainOfThought
      className="motion-safe:starting:opacity-0 motion-safe:[transition:opacity_var(--ease-micro)]"
      data-tool-state={row.state}
    >
      <ChainOfThoughtHeader status={statusOf[row.state]}>{row.title}</ChainOfThoughtHeader>
      <ChainOfThoughtContent>
        {row.lines.map((line) => (
          <ChainOfThoughtStep key={line.id} data-tool-state={line.state} status={statusOf[line.state]}>
            {line.text}
          </ChainOfThoughtStep>
        ))}
      </ChainOfThoughtContent>
    </ChainOfThought>
  )
}

function PieceView({ piece, activeTool }: { piece: ReplyPiece; activeTool: string | undefined }) {
  if (piece.kind === "steps") return <StepsRow row={piece} activeTool={activeTool} />
  return <MessageResponse>{piece.text}</MessageResponse>
}

function UndoLink({ onUndo }: { onUndo: (() => void) | undefined }) {
  return (
    <button
      type="button"
      className="-ml-1.5 flex h-6 items-center gap-1.5 self-start rounded-[var(--shape-control)] px-1.5 text-xs text-muted-foreground outline-hidden [transition:color_var(--ease-micro)] hover:text-foreground disabled:opacity-50"
      disabled={onUndo === undefined}
      onClick={onUndo}
    >
      <EditorIcon name="undo" size={13} />
      {productCopy.undo}
    </button>
  )
}

const staysOf = (exchange: AiraExchange) =>
  undoStaysNote("Aira", {
    kept: exchange.kept ?? [],
    later: exchange.later ?? [],
    left: exchange.left ?? [],
    waiting: exchange.waiting ?? [],
  })

function Undone({ stays }: { readonly stays: string }) {
  const plain = stays === ""
  return (
    <p
      className={cn("flex min-h-6 gap-1.5 text-xs text-muted-foreground", plain ? "items-center" : "items-start py-1")}
      data-aira-undone
    >
      <EditorIcon name="undo" size={13} className={plain ? "shrink-0" : "mt-px shrink-0"} />
      <span>
        {airaCopy.undone}
        {plain ? null : ` ${stays}`}
      </span>
    </p>
  )
}

function UndoFailed({ reason }: { readonly reason: NonNullable<AiraExchange["undoFailed"]> }) {
  return (
    <p className="flex min-h-6 items-center text-xs text-muted-foreground" data-undo-failed>
      {reason === "size" ? agentRunsCopy.undoTooLarge : airaCopy.undoFailed}
    </p>
  )
}

function UndoStays({ stays }: { readonly stays: string }) {
  return (
    <p className="flex min-h-6 items-center py-1 text-xs text-pretty text-muted-foreground" data-undo-stays>
      {stays}
    </p>
  )
}

function UndoRefused() {
  return (
    <p className="flex min-h-6 items-center text-xs text-muted-foreground" data-undo-refused>
      {airaCopy.undoRefused}
    </p>
  )
}

const cardButton = `h-8 rounded-lg bg-white px-3 text-[length:var(--type-dense)] font-medium text-foreground hover:bg-white active:translate-y-0 ${surfaceShadow}`

function FailedCard({
  title,
  body,
  onUndo,
  onRetry,
  action = airaCopy.retry,
}: {
  title: string
  body: ReactNode
  action?: string
  onUndo: (() => void) | undefined
  onRetry: (() => void) | undefined
}) {
  return (
    <div className={cardClass} data-aira-failed>
      <span className="flex items-center gap-2">
        <FailedMark />
        <span className={cardTitle}>{title}</span>
      </span>
      {typeof body === "string" ? <p className={cardBody}>{body}</p> : body}
      {onUndo === undefined && onRetry === undefined ? null : (
        <span className="flex items-center gap-2">
          {onRetry === undefined ? null : (
            <Button type="button" variant="ghost" className={cardButton} onClick={() => onRetry()}>
              {action}
            </Button>
          )}
          {onUndo === undefined ? null : (
            <Button type="button" variant="ghost" className={cardButton} onClick={onUndo}>
              {productCopy.undo}
            </Button>
          )}
        </span>
      )}
    </div>
  )
}

function StuckCard({
  title,
  body,
  changed,
  onUndo,
  onNewChat,
}: {
  title: string
  body: string
  changed: boolean
  onNewChat?: (() => void) | undefined
  onUndo: (() => void) | undefined
}) {
  return (
    <div className={cardClass} data-aira-stuck>
      <span className="flex items-center gap-2">
        <FailedMark />
        <span className={cardTitle}>{title}</span>
      </span>
      <p className={cardBody}>{changed ? `${body} ${airaCopy.keptNote}` : body}</p>
      {onUndo === undefined && onNewChat === undefined ? null : (
        <span className="flex items-center gap-2">
          {onNewChat === undefined ? null : (
            <Button type="button" variant="ghost" className={cardButton} data-aira-new-chat onClick={onNewChat}>
              {airaCopy.newChat}
            </Button>
          )}
          {onUndo === undefined ? null : (
            <Button type="button" variant="ghost" className={cardButton} onClick={onUndo}>
              {productCopy.undo}
            </Button>
          )}
        </span>
      )}
    </div>
  )
}

function CountryCard() {
  return (
    <div className={cardClass} data-aira-country>
      <span className="flex items-center gap-2">
        <FailedMark />
        <span className={cardTitle}>{airaCopy.notOffered}</span>
      </span>
      <p className={cardBody}>{airaCopy.notOfferedBody}</p>
    </div>
  )
}

function LimitCard({ resets, edits }: { resets: string | undefined; edits: string }) {
  return (
    <div className={cardClass}>
      <span className="flex items-center gap-2">
        <LimitMark />
        <span className={cardTitle}>{productCopy.usageLimitTitle}</span>
      </span>
      <p className={cardBody}>{resets === undefined ? edits : `${edits} ${airaLimitBodyOn(resetsWhen(resets))}`}</p>
      <span className="flex items-center">
        <a
          href={settingsPaths.usage}
          className={buttonVariants({
            variant: "ghost",
            className: cardButton,
          })}
        >
          {airaCopy.viewUsage}
        </a>
      </span>
    </div>
  )
}

type Retry = (request?: string) => void

function cardOf(
  exchange: AiraExchange,
  resets: string | undefined,
  onUndo: (() => void) | undefined,
  onRetry: Retry | undefined,
  onNewChat: (() => void) | undefined,
): ReactNode | null {
  const undoable = exchange.runs.length > 0
  const interruption = interrupted[exchange.end]
  if (interruption !== undefined || exchange.end === "out-of-usage") {
    const uncertain = exchange.steps.some((step) => step.kind === "tool" && step.refusal === "unreached")
    const edits = uncertain ? airaCopy.editsUnconfirmed : undoable ? airaCopy.editsKept : airaCopy.noEdits
    if (interruption === undefined) return <LimitCard resets={resets} edits={edits} />
    return (
      <FailedCard
        title={interruption.title}
        body={interruption.hint === "" ? edits : `${edits} ${interruption.hint}`}
        action={exchange.end === "cut-off" ? airaCopy.continueReply : airaCopy.retry}
        onUndo={undefined}
        onRetry={onRetry}
      />
    )
  }
  if (exchange.end === "country") return <CountryCard />
  if (exchange.end === "off") {
    return <StuckCard title={airaCopy.offTitle} body={airaCopy.offBody} changed={undoable} onUndo={onUndo} />
  }
  if (exchange.end === "malformed") {
    return (
      <StuckCard
        title={airaCopy.malformedTitle}
        body={airaCopy.malformedBody}
        changed={undoable}
        onUndo={onUndo}
        onNewChat={onNewChat}
      />
    )
  }
  const issue = fontRefusal(exchange)?.fontIssue
  if (issue !== undefined) {
    const coverage = issue.kind === "coverage"
    const request = airaFontRequest(issue.layers, issue.target)
    const title = coverage
      ? airaCopy.missingFontTitle
      : issue.kind === "shaping"
        ? airaCopy.shapingTitle
        : airaCopy.pendingFontTitle
    return (
      <FailedCard
        title={title}
        body={<StepReason text={airaFontIssue(issue)} className={cardBody} />}
        action={coverage ? airaCopy.fixFonts : airaCopy.retry}
        onUndo={onUndo}
        onRetry={
          onRetry === undefined || issue.kind === "shaping" ? undefined : () => onRetry(coverage ? request : undefined)
        }
      />
    )
  }
  if (exchange.end === "failed") {
    const body = undoable ? airaCopy.failedKept : airaCopy.failedNothing
    return <FailedCard title={airaCopy.failedTitle} body={body} onUndo={onUndo} onRetry={onRetry} />
  }
  if (exchange.end === "done" && refusedLast(exchange.steps)) {
    return (
      <FailedCard title={airaCopy.stepsFailedTitle} body={airaCopy.stepsFailedBody} onUndo={onUndo} onRetry={onRetry} />
    )
  }
  return null
}

function undoNoteOf(exchange: AiraExchange): ReactNode | null {
  if (exchange.undoRefused === true) return <UndoRefused />
  if (exchange.undoFailed !== undefined) return <UndoFailed reason={exchange.undoFailed} />
  const stays = exchange.end === "undone" ? "" : staysOf(exchange)
  return stays === "" ? null : <UndoStays stays={stays} />
}

function endingOf(
  exchange: AiraExchange,
  resets: string | undefined,
  onUndo: (() => void) | undefined,
  onRetry: Retry | undefined,
  onNewChat: (() => void) | undefined,
): ReactNode | null {
  const undoable = exchange.runs.length > 0
  const undoOffer = undoable ? onUndo : undefined
  const note = undoNoteOf(exchange)
  const card = cardOf(exchange, resets, undoOffer, onRetry, onNewChat)
  if (card !== null) {
    const undoBelow = undoable && (interrupted[exchange.end] !== undefined || exchange.end === "out-of-usage")
    return (
      <>
        {card}
        {note}
        {undoBelow ? <UndoLink onUndo={undoOffer} /> : null}
      </>
    )
  }
  if (exchange.end === "undone") return <Undone stays={staysOf(exchange)} />
  if ((exchange.end === "done" || exchange.end === "stopped") && undoable) {
    if (note === null) return <UndoLink onUndo={onUndo} />
    return (
      <div className="flex flex-col">
        {note}
        <UndoLink onUndo={onUndo} />
      </div>
    )
  }
  return null
}

function remainingSteps(steps: readonly AiraStep[]): readonly AiraStep[] {
  const handled = new Set<string>()
  return steps
    .toReversed()
    .filter((step) => {
      if (step.kind !== "tool") return true
      for (const frame of step.bakedLayouts ?? []) handled.add(frame)
      const target = step.fontIssue?.target
      if (target === undefined) return true
      if (handled.has(target)) return false
      handled.add(target)
      return true
    })
    .reverse()
}

function lastAttempt(steps: readonly AiraStep[]): readonly AiraStep[] {
  return remainingSteps(steps.slice(steps.findLastIndex((step) => step.kind === "retry") + 1))
}

function fontRefusal(exchange: AiraExchange) {
  if (exchange.end !== "done" && exchange.end !== "failed") return undefined
  return lastAttempt(exchange.steps).findLast(
    (step): step is Extract<AiraStep, { kind: "tool" }> =>
      step.kind === "tool" && step.state === "refused" && step.fontIssue !== undefined,
  )
}

export function refusedLast(steps: readonly AiraStep[]): boolean {
  return lastAttempt(steps).some((step) => step.kind === "tool" && step.state === "refused")
}

export function retryable(exchange: AiraExchange): boolean {
  return (
    exchange.end === "failed" ||
    interrupted[exchange.end] !== undefined ||
    (exchange.end === "done" && refusedLast(exchange.steps))
  )
}

export function ExchangeView({
  exchange,
  resets,
  phase = "waiting",
  activeTool,
  slow = false,
  onUndo,
  onRetry,
  onNewChat,
}: {
  exchange: AiraExchange
  resets: string | undefined
  phase?: Activity | undefined
  activeTool?: string | undefined
  slow?: boolean
  onUndo: (() => void) | undefined
  onNewChat?: (() => void) | undefined
  onRetry: Retry | undefined
}) {
  const separate = fontRefusal(exchange)
  const steps = remainingSteps(exchange.steps).filter((step) => step !== separate)
  const parts = segments({ ...exchange, steps })
  const ending = endingOf(exchange, resets, onUndo, onRetry, onNewChat)
  const activity =
    exchange.end === "working" || exchange.end === "stopped" ? (
      <AiraActivity phase={exchange.end === "stopped" ? "stopped" : phase} slow={slow} />
    ) : null
  if (parts.at(-1)?.from !== "assistant" && (activity !== null || ending !== null)) {
    parts.push({ from: "assistant", steps: [] })
  }
  return (
    <>
      {parts.map((part, index) =>
        part.from === "user" ? (
          <Asked key={index} text={part.text} files={part.files} />
        ) : (
          <Message key={index} from="assistant">
            {index === parts.length - 1 ? activity : null}
            {replyPieces(part.steps).map((piece, at) => (
              <PieceView key={at} piece={piece} activeTool={activeTool} />
            ))}
            {index === parts.length - 1 ? ending : null}
          </Message>
        ),
      )}
    </>
  )
}

export function UsagePop({ usage }: { usage: WeekUsage }) {
  const percent = usagePercent(usage)
  return (
    <PopoverContent
      align="end"
      sideOffset={8}
      aria-label={productCopy.usageTitle}
      className="w-55 gap-2 rounded-[var(--shape-card)] bg-white p-3 text-foreground shadow-[0px_0px_0px_1px_var(--black-8),0px_8px_24px_var(--black-10)] ring-0"
    >
      <span className="flex items-center justify-between text-xs font-medium text-foreground">
        {productCopy.usageTitle}
        <span>{`${String(percent)}%`}</span>
      </span>
      <span className="flex h-1 rounded-full bg-line">
        <span
          data-usage-fill
          className={cn("block h-1 rounded-full", percent >= 100 ? "bg-destructive" : "bg-primary")}
          style={{ width: `${String(percent)}%` }}
        />
      </span>
      <span className="flex items-center justify-between gap-2">
        <span className="text-[length:var(--type-caption)] text-muted-foreground">
          {usageResetsOn(resetsWhen(usage.resets))}
        </span>
        <a
          href={settingsPaths.usage}
          aria-label={usageCopy.seeAllName}
          className="-mr-1 flex shrink-0 items-center gap-0.5 rounded-[var(--shape-control)] px-1 text-[length:var(--type-caption)] font-medium text-foreground outline-hidden"
        >
          {usageCopy.seeAll}
          <EditorIcon name="arrowr" size={11} />
        </a>
      </span>
    </PopoverContent>
  )
}

function FailedMark() {
  return (
    <span className="flex size-5 items-center justify-center rounded-[var(--shape-control)] bg-[linear-gradient(180deg,var(--danger-light),var(--destructive))] shadow-[inset_0px_1px_0px_var(--white-35),0px_0px_0px_1px_var(--danger-edge),0px_1px_2px_var(--black-12)]">
      <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
        <path d="M6 2.6v4.2" stroke="var(--background)" strokeWidth="1.9" strokeLinecap="round" />
        <circle cx="6" cy="9.2" r="1" fill="var(--background)" />
      </svg>
    </span>
  )
}

function LimitMark() {
  return (
    <span className="flex size-5 items-center justify-center rounded-[var(--shape-control)] bg-[linear-gradient(180deg,var(--danger-light),var(--destructive))] shadow-[0_1px_0_0_rgb(255_255_255/35%),0_0_0_1px_var(--danger-edge),0_1px_2px_rgb(0_0_0/12%)]">
      <span className="size-[var(--space-8)] rounded-full shadow-[0_0_0_0.82px_var(--background),inset_0_0_0_0.82px_var(--background)]" />
    </span>
  )
}
