import { undoStaysNote } from "@airdesign/catalog"
import { limits, sameValue } from "@airdesign/doom"
import { agentRunsCopy } from "@/copy/agent-runs-copy"
import { cn } from "@/lib/class-names"
import { Fragment, memo, type ReactNode } from "react"
import { Button, buttonVariants } from "@/components/ui/button"
import { StepReason, StepsRow } from "@/aira/aira-steps-row"
import { Message, MessageResponse } from "@/components/ai-elements/message"
import { airaCopy, airaFileCopy, airaFontRequest } from "@/copy/aira-copy"
import { productCopy, usageLimitBodyOn, usageResetsOn } from "@/copy/product-copy"
import { usageCopy } from "@/copy/usage-copy"
import { PopoverContent } from "@/components/ui/popover"
import type { WeekUsage } from "@/aira/aira-wire"
import { surfaceShadow } from "@/components/ui/shadows"
import { EditorIcon } from "@/components/ui/editor-icons"
import type { AiraEnd, AiraExchange, AiraStep } from "@/aira/aira-loop"
import { AiraQuestionCard } from "@/aira/aira-question"
import { AiraPlan, AiraRunSummary, type RunSlides } from "@/aira/aira-run-views"
import { AiraActivity, type Activity } from "@/aira/aira-activity"
import {
  changedHere,
  fontRefusal,
  pieceKeys,
  refusedLast,
  replyPieces,
  segments,
  shownSteps,
  type ReplyPiece,
} from "@/aira/aira-steps"
import { resetsWhen, usagePercent } from "@/aira/aira-usage"
import { settingsPaths } from "@/account/settings-paths"
import { Asked } from "@/aira/aira-asked"
import { resumableRun } from "@/aira/aira-resume"
import { cardClass, cardTitle, ContinueCard, FailedMark, LimitMark } from "@/aira/aira-cards"
import { useOpenProduct } from "@/lib/open-product"
import type { Product } from "@airdesign/doom"

const cardBody = "text-[length:var(--type-dense)] leading-[1.5] text-quiet"
const interrupted: Partial<Record<AiraEnd, { readonly title: string; readonly hint: string }>> = airaCopy.interrupted

type PieceProps = {
  readonly piece: ReplyPiece
  readonly activeTool: string | undefined
  readonly inking: boolean
  readonly nib: boolean
  readonly onAnswer: ((id: string, text: string) => void) | undefined
}

const PieceView = memo(function PieceView({ piece, activeTool, inking, nib, onAnswer }: PieceProps) {
  if (piece.kind === "question") return <AiraQuestionCard step={piece} onAnswer={onAnswer} />
  if (piece.kind === "steps") return <StepsRow row={piece} activeTool={activeTool} />
  return (
    <MessageResponse inking={inking} nib={nib}>
      {piece.text}
    </MessageResponse>
  )
}, sameValue)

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

function undoneNote(exchange: AiraExchange): string {
  const files = new Set(exchange.others?.map(({ deck }) => deck)).size
  return [staysOf(exchange), files === 0 ? "" : airaCopy.othersNotUndone(files)].filter(Boolean).join(" ")
}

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
      {reason === "size"
        ? agentRunsCopy.undoTooLarge
        : reason === "expired"
          ? agentRunsCopy.undoTooOld(limits.undoDays)
          : airaCopy.undoFailed}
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
  const product = useOpenProduct()
  return (
    <div className={cardClass} data-aira-country>
      <span className="flex items-center gap-2">
        <FailedMark />
        <span className={cardTitle}>{airaCopy.notOffered}</span>
      </span>
      <p className={cardBody}>{airaFileCopy[product].notOfferedBody}</p>
    </div>
  )
}

function NewcomersCard({ resets, edits }: { resets: string | undefined; edits: string }) {
  const product = useOpenProduct()
  return (
    <div className={cardClass} data-aira-newcomers>
      <span className="flex items-center gap-2">
        <LimitMark />
        <span className={cardTitle}>{airaCopy.newcomersTitle}</span>
      </span>
      <p className={cardBody}>
        {resets === undefined ? edits : `${edits} ${airaFileCopy[product].newcomersBody(resetsWhen(resets))}`}
      </p>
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
      <p className={cardBody}>{resets === undefined ? edits : `${edits} ${usageLimitBodyOn(resetsWhen(resets))}`}</p>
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
  product: Product,
  exchange: AiraExchange,
  resets: string | undefined,
  onUndo: (() => void) | undefined,
  onRetry: Retry | undefined,
  onNewChat: (() => void) | undefined,
): ReactNode | null {
  const undoable = changedHere(exchange)
  const elsewhere = (exchange.others?.length ?? 0) > 0
  const interruption = interrupted[exchange.end]
  const limited = exchange.end === "out-of-usage" || exchange.end === "newcomers"
  if (interruption !== undefined || limited) {
    const uncertain = exchange.steps.some((step) => step.kind === "tool" && step.refusal === "unreached")
    const edits = uncertain
      ? airaFileCopy[product].editsUnconfirmed
      : undoable
        ? airaFileCopy[product].editsKept
        : elsewhere
          ? airaCopy.othersKept
          : airaCopy.noEdits
    if (exchange.end === "newcomers") return <NewcomersCard resets={resets} edits={edits} />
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
    return (
      <StuckCard title={airaCopy.offTitle} body={airaFileCopy[product].offBody} changed={undoable} onUndo={onUndo} />
    )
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
        body={<StepReason text={airaFileCopy[product].fontIssue(issue)} className={cardBody} />}
        action={coverage ? airaCopy.fixFonts : airaCopy.retry}
        onUndo={onUndo}
        onRetry={
          onRetry === undefined || issue.kind === "shaping" ? undefined : () => onRetry(coverage ? request : undefined)
        }
      />
    )
  }
  if (exchange.end === "failed") {
    const body = undoable
      ? airaCopy.failedKept
      : elsewhere
        ? airaCopy.failedOthersKept
        : airaFileCopy[product].failedNothing
    return <FailedCard title={airaCopy.failedTitle} body={body} onUndo={onUndo} onRetry={onRetry} />
  }
  if (exchange.end === "done" && refusedLast(exchange.steps)) {
    return (
      <FailedCard
        title={airaCopy.stepsFailedTitle}
        body={airaFileCopy[product].stepsFailedBody}
        onUndo={onUndo}
        onRetry={onRetry}
      />
    )
  }
  return null
}

const undoOffered = (exchange: AiraExchange) =>
  exchange.runs.length > 0 && exchange.undoFailed !== "size" && exchange.undoFailed !== "expired"

function undoNoteOf(exchange: AiraExchange): ReactNode | null {
  if (exchange.undoRefused === true) return <UndoRefused />
  if (exchange.undoFailed !== undefined) return <UndoFailed reason={exchange.undoFailed} />
  const stays = exchange.end === "undone" ? "" : staysOf(exchange)
  return stays === "" ? null : <UndoStays stays={stays} />
}

function endingOf(
  product: Product,
  exchange: AiraExchange,
  resets: string | undefined,
  onUndo: (() => void) | undefined,
  onRetry: Retry | undefined,
  onNewChat: (() => void) | undefined,
  continuation: ReactNode,
  slides: RunSlides | undefined,
  reply: string | undefined,
  dealt: boolean,
): ReactNode | null {
  const undoable = undoOffered(exchange)
  const undoOffer = undoable ? onUndo : undefined
  const note = undoNoteOf(exchange)
  if (exchange.end === "undone") return <Undone stays={undoneNote(exchange)} />
  if (exchange.run !== undefined && exchange.end !== "working") {
    return (
      <>
        {continuation ?? cardOf(product, exchange, resets, undefined, onRetry, onNewChat)}
        <AiraRunSummary
          run={exchange.run}
          stopped={exchange.end === "stopped"}
          slides={slides}
          changed={exchange.runs}
          reply={reply}
          dealt={dealt}
        >
          {note}
          {continuation === null && undoable ? <UndoLink onUndo={undoOffer} /> : null}
        </AiraRunSummary>
      </>
    )
  }
  const card = continuation ?? cardOf(product, exchange, resets, undoOffer, onRetry, onNewChat)
  if (card !== null) {
    const undoBelow =
      continuation === null &&
      undoable &&
      (interrupted[exchange.end] !== undefined || exchange.end === "out-of-usage" || exchange.end === "newcomers")
    return (
      <>
        {card}
        {note}
        {undoBelow ? <UndoLink onUndo={undoOffer} /> : null}
      </>
    )
  }
  if ((exchange.end === "done" || exchange.end === "stopped") && undoable) {
    if (note === null) return <UndoLink onUndo={onUndo} />
    return (
      <div className="flex flex-col">
        {note}
        <UndoLink onUndo={onUndo} />
      </div>
    )
  }
  return note
}

function closingText(steps: readonly AiraStep[]): number {
  const before = steps.findLastIndex((step) => step.kind !== "text")
  return steps.length - before - 1
}

export function retryable(exchange: AiraExchange): boolean {
  return (
    exchange.end === "failed" ||
    interrupted[exchange.end] !== undefined ||
    (exchange.end === "done" && refusedLast(exchange.steps))
  )
}

export const ExchangeView = memo(function ExchangeView({
  exchange,
  resets,
  phase = "waiting",
  activeTool,
  onUndo,
  onRetry,
  onNewChat,
  onAnswer,
  onResume,
  runSlides,
  onExpandOutline,
  dealt = false,
}: {
  dealt?: boolean
  exchange: AiraExchange
  resets: string | undefined
  runSlides?: RunSlides | undefined
  onExpandOutline?: () => void
  phase?: Activity | undefined
  activeTool?: string | undefined
  onUndo: (() => void) | undefined
  onNewChat?: (() => void) | undefined
  onAnswer?: ((id: string, text: string) => void) | undefined
  onRetry: Retry | undefined
  onResume?: (() => void) | undefined
}) {
  const product = useOpenProduct()
  const resume = onResume === undefined ? undefined : resumableRun(exchange)
  const separate = resume === undefined ? fontRefusal(exchange) : undefined
  const shown = shownSteps(exchange).filter((step) => step !== separate)
  const receipt = exchange.run !== undefined && exchange.end !== "working" && exchange.end !== "undone"
  const closing = receipt ? closingText(shown) : 0
  const steps = shown.slice(0, shown.length - closing)
  const reply =
    closing === 0
      ? undefined
      : shown
          .slice(-closing)
          .map((step) => (step.kind === "text" ? step.text : ""))
          .join("\n\n")
  const parts = segments({ ...exchange, steps })
  const ending = endingOf(
    product,
    exchange,
    resets,
    onUndo,
    onRetry,
    onNewChat,
    resume === undefined || onResume === undefined ? null : (
      <ContinueCard
        progress={airaCopy.rowsLeft(resume.left, resume.run.rows.length)}
        onResume={onResume}
        undo={!undoOffered(exchange) || onUndo === undefined ? null : <UndoLink onUndo={onUndo} />}
      />
    ),
    runSlides,
    reply,
    dealt,
  )
  const last = exchange.steps.at(-1)
  const waiting = last?.kind === "question" && last.answer === undefined
  const shownByItself = exchange.end === "working" && (phase === "writing" || phase === "tool")
  const activity =
    (exchange.end === "working" && !waiting && !shownByItself) ||
    (exchange.end === "stopped" && resume === undefined) ? (
      <AiraActivity phase={exchange.end === "stopped" ? "stopped" : phase} />
    ) : null
  if (parts.at(-1)?.from !== "assistant" && (activity !== null || ending !== null || exchange.run !== undefined)) {
    parts.push({ from: "assistant", steps: [] })
  }
  const planAt = parts.findIndex((part) => part.from === "assistant")
  const plan =
    exchange.run === undefined || exchange.unplanned === true ? null : (
      <AiraPlan run={exchange.run} slides={runSlides} live={exchange.end === "working"} onExpand={onExpandOutline} />
    )
  return (
    <>
      {parts.map((part, index) => {
        if (part.from === "user")
          return <Asked key={index} text={part.text} files={part.files} target={part.target} pickedUp={part.pickedUp} />
        const pieces = replyPieces(product, part.steps)
        const keys = pieceKeys(pieces)
        const planned = index === planAt ? plan : null
        const writing =
          exchange.end === "working" && index === parts.length - 1
            ? pieces.findLastIndex((piece) => piece.kind === "text")
            : -1
        const planAfter = planned !== null && pieces[0]?.kind === "text" ? 1 : 0
        return (
          <Message key={index} from="assistant">
            {pieces.map((piece, at) => (
              <Fragment key={keys[at]}>
                {at === planAfter ? planned : null}
                <PieceView
                  piece={piece}
                  activeTool={piece.kind === "steps" && piece.running?.id === activeTool ? activeTool : undefined}
                  inking={at === writing}
                  nib={at === writing && phase === "writing" && at === pieces.length - 1}
                  onAnswer={onAnswer}
                />
              </Fragment>
            ))}
            {planAfter >= pieces.length ? planned : null}
            {index === parts.length - 1 ? activity : null}
            {index === parts.length - 1 ? ending : null}
          </Message>
        )
      })}
    </>
  )
})

export function UsagePop({ usage }: { usage: WeekUsage }) {
  const percent = usagePercent(usage)
  return (
    <PopoverContent
      align="end"
      sideOffset={8}
      aria-label={productCopy.usageTitle}
      className="w-72 gap-2 rounded-[var(--shape-card)] bg-white p-3 text-foreground shadow-[0px_0px_0px_1px_var(--black-8),0px_8px_24px_var(--black-10)] ring-0"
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
