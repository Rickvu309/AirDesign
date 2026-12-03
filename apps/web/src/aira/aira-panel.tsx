import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverTrigger } from "@/components/ui/popover"
import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation"
import { useConversationFollow } from "@/components/ai-elements/conversation-follow"
import { airaBackOn, airaCopy } from "@/copy/aira-copy"
import { productCopy } from "@/copy/product-copy"
import { UsageRing } from "@/aira/usage-ring"
import { EditorIcon } from "@/components/ui/editor-icons"
import { cn } from "@/lib/class-names"
import { airaChat, askAira, retryAira, settledByRuns, type AiraChat, type AskOptions } from "@/aira/aira-loop"
import { resumeAira } from "@/aira/aira-resume"
import { type UndoRun, undoExchange } from "@/aira/aira-undo"
import { airaActivityAfter, airaActivityCopy, type ReplyActivity } from "@/aira/aira-activity"
import type { RunSlides } from "@/aira/aira-run-views"
import { AiraPlanDock } from "@/aira/aira-plan-dock"
import { AiraComposer } from "@/aira/aira-composer"
import { AiraQueue, type QueuedRequest } from "@/aira/aira-queue"
import { targetKey, type AiraRequest, type AiraTarget } from "@/aira/aira-target"
import { ExchangeView, UsagePop, retryable } from "@/aira/aira-reply"
import { resetsWhen, usagePercent } from "@/aira/aira-usage"
import { AiraWelcome } from "@/aira/aira-welcome"
import { chatTitle } from "@/aira/aira-history"
import { deviceChats, useChatHistory, type ChatStore } from "@/aira/aira-history-hook"
import { AiraHistoryMenu } from "@/aira/aira-history-menu"
import { signInAddress } from "@/account/sign-in-address"
import { useWeekUsage, type UsageLoad } from "@/aira/usage-load"
import { clearFirstRequest } from "@/lib/first-request"
import { useAiraFileDrop } from "@/aira/use-aira-file-drop"
import { readAttachments, type Attachment } from "@/aira/aira-attachments"
import { askToNotify, canAskToNotify, isLongRun, notifyFinished } from "@/aira/aira-notice"

export type AiraStart = {
  readonly chat?: AiraChat
  readonly draft?: string
  readonly files?: readonly Attachment[]
  readonly request?: string
  readonly queued?: readonly QueuedRequest[]
  readonly target?: AiraTarget
  readonly usage?: () => Promise<UsageLoad>
  readonly requestNotification?: () => void
}

const longWaitMs = 10_000
const headControl = "outline-hidden active:translate-y-0"

export function AiraPanel({
  deck,
  hidden,
  opened,
  pendingFonts,
  captureReview,
  changedSlides,
  undo: undoRun,
  online = true,
  now = Date.now,
  mint = () => crypto.randomUUID(),
  store = deviceChats,
  start = {},
  undoneRun = () => undefined,
  runSlides,
  onWorking,
  target: selected,
  hasSlides = false,
  onFinishedAway,
}: {
  deck: string
  hidden: boolean
  opened?: () => Promise<unknown>
  pendingFonts?: () => readonly string[]
  captureReview?: AskOptions["captureReview"]
  changedSlides?: AskOptions["changedSlides"]
  undo: UndoRun
  online?: boolean
  now?: () => number
  mint?: () => string
  store?: ChatStore
  start?: AiraStart
  undoneRun?: (run: string) => boolean | undefined
  runSlides?: RunSlides
  onWorking?: (working: boolean) => void
  target?: AiraTarget | undefined
  hasSlides?: boolean
  onFinishedAway?: () => void
}) {
  const [chat, setChat] = useState(() => start.chat ?? airaChat(deck))
  const [draft, setDraft] = useState(start.draft ?? "")
  const [files, setFiles] = useState(start.files ?? [])
  const [reading, setReading] = useState(false)
  const [fileError, setFileError] = useState<string>()
  const readingFiles = useRef<ReturnType<typeof readAttachments> | null>(null)
  const [queued, setQueued] = useState<readonly QueuedRequest[]>(start.queued ?? [])
  const selection = selected ?? start.target
  const selectedKey = selection === undefined ? undefined : targetKey(selection)
  const [dismissal, setDismissal] = useState({ key: selectedKey, dismissed: false })
  if (dismissal.key !== selectedKey) setDismissal({ key: selectedKey, dismissed: false })
  const target = dismissal.key === selectedKey && dismissal.dismissed ? undefined : selection
  const [undoing, setUndoing] = useState(false)
  const [settling, setSettling] = useState(false)
  const [slow, setSlow] = useState(false)
  const [activity, setActivity] = useState<ReplyActivity>()
  const [checking, setChecking] = useState<string>()
  const latest = useRef(chat)
  const waiting = useRef<readonly QueuedRequest[]>(start.queued ?? [])
  const queueId = useRef(start.queued?.length ?? 0)
  const answerer = useRef<{ id: string; resolve: (text: string) => void } | undefined>(undefined)
  const stopper = useRef<AbortController | null>(null)
  const finishing = useRef<Promise<AiraChat | undefined>>(Promise.resolve(undefined))
  const field = useRef<HTMLTextAreaElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const inComposer = useRef(false)
  const returnToComposer = useRef(false)
  const sentOnce = useRef(false)
  const last = chat.exchanges.at(-1)
  const working = last?.end === "working"
  const busy = working || settling || undoing
  const lastStep = last?.steps.at(-1)
  const answering = working && lastStep?.kind === "question" && lastStep.answer === undefined
  useEffect(() => {
    onWorking?.(working)
  }, [working, onWorking])
  const { usage, available, loaded, refresh: refreshUsage } = useWeekUsage(chat.usage, online, start.usage)
  const limit = last?.end === "out-of-usage" && usage !== null ? airaBackOn(resetsWhen(usage.resets)) : undefined
  const notOffered = !available || last?.end === "country"
  const blocked = notOffered ? airaCopy.unavailable : last?.end === "malformed" ? airaCopy.malformedBlocked : limit
  const { dropping, transfer } = useAiraFileDrop(blocked === undefined && !working && !reading, attach)
  const empty = chat.exchanges.length === 0
  const asked = chat.exchanges[0]?.asked || chat.exchanges[0]?.files?.[0]?.name
  const { viewport, content, away, toLatest, readHere, onScroll } = useConversationFollow(empty)
  const history = useChatHistory({
    deck,
    now,
    mint,
    store,
    onRestore: display,
    empty: () => latest.current.exchanges.length === 0,
  })
  const title = history.current?.title ?? (asked === undefined ? airaCopy.chatsTitle : chatTitle(asked))
  const requestNotification = start.requestNotification ?? (canAskToNotify() ? askToNotify : undefined)

  const malformed = last?.end === "malformed"

  useEffect(
    () => () => {
      stopper.current?.abort()
      readingFiles.current = null
    },
    [],
  )

  useEffect(() => {
    function moved(event: FocusEvent) {
      if (event.target !== field.current) inComposer.current = false
    }
    document.addEventListener("focusin", moved)
    return () => document.removeEventListener("focusin", moved)
  }, [])

  useEffect(() => {
    if (!malformed || busy || !inComposer.current) return
    const button = panel.current?.querySelector<HTMLElement>("[data-aira-stuck] [data-aira-new-chat]")
    if (button === undefined || button === null) return
    button.focus()
    inComposer.current = false
  }, [malformed, busy])

  useEffect(() => {
    if (!returnToComposer.current || blocked !== undefined) return
    returnToComposer.current = false
    field.current?.focus()
  }, [chat, blocked])

  function display(next: AiraChat) {
    latest.current = next
    setChat(next)
  }

  function shown(next: AiraChat) {
    display(next)
    history.remember(next)
  }

  function showQueue(next: readonly QueuedRequest[]) {
    waiting.current = next
    setQueued(next)
  }

  function takeQueued(id = waiting.current[0]?.id): QueuedRequest | undefined {
    const request = waiting.current.find((item) => item.id === id)
    if (request !== undefined) showQueue(waiting.current.filter((item) => item.id !== id))
    return request
  }

  function sendQueued(id?: number) {
    const request = takeQueued(id)
    if (request === undefined) return
    toLatest()
    void run((chat, options) => askAira(chat, request.text, { ...options, target: request.target, pickedUp: true }))
  }

  function answer(id: string, text: string) {
    const pending = answerer.current
    if (pending?.id !== id) return false
    answerer.current = undefined
    pending.resolve(text)
    field.current?.focus()
    return true
  }

  async function run(start: (chat: AiraChat, options: AskOptions) => Promise<AiraChat>) {
    const controller = new AbortController()
    stopper.current = controller
    setSettling(true)
    setSlow(false)
    const timer = setTimeout(() => {
      if (stopper.current === controller && !controller.signal.aborted) setSlow(true)
    }, longWaitMs)
    const asking = start(latest.current, {
      signal: controller.signal,
      show: (next, event) => {
        if (stopper.current !== controller) return
        shown(next)
        if (event !== undefined) setActivity((previous) => airaActivityAfter(previous, event))
        if (event?.type === "end" && event.end === "done" && document.hidden && isLongRun(next.exchanges.at(-1)?.run)) {
          onFinishedAway?.()
          notifyFinished()
        }
        if (event?.type === "ask" || event?.type === "retry") setChecking(undefined)
        if (event?.type === "plan-checking") setChecking(event.key)
      },
      onToolStart: ({ id, name }) => {
        if (stopper.current === controller)
          setActivity((previous) => airaActivityAfter(previous, { type: "running", id, name }))
      },
      added: takeQueued,
      question: (id, resolve) => {
        answerer.current = { id, resolve }
      },
      after: finishing.current,
      ...(opened === undefined ? {} : { opened: opened() }),
      ...(pendingFonts === undefined ? {} : { pendingFonts }),
      ...(captureReview === undefined ? {} : { captureReview }),
      ...(changedSlides === undefined ? {} : { changedSlides }),
    })
    finishing.current = asking
    const done = await asking.finally(() => clearTimeout(timer))
    if (done.exchanges.at(-1)?.end === "stopped") refreshUsage()
    if (stopper.current !== controller) return
    stopper.current = null
    answerer.current = undefined
    setSettling(false)
    shown(done)
    const end = done.exchanges.at(-1)?.end
    if (end === "signed-out") {
      window.location.assign(signInAddress(window.location))
      return
    }
    if (end === "done") sendQueued()
  }

  function ask(said: string, target?: AiraTarget, sources: readonly Attachment[] = []) {
    const text = said.trim()
    if ((text === "" && sources.length === 0) || blocked !== undefined || undoing) return false
    toLatest()
    const question = answerer.current
    if (question !== undefined && stopper.current?.signal.aborted !== true)
      return text !== "" && sources.length === 0 && answer(question.id, text)
    if (latest.current.exchanges.at(-1)?.end !== "working") {
      void run((chat, options) => askAira(chat, text, { ...options, target }, sources))
      return true
    }
    if (sources.length > 0) return false
    const request: AiraRequest = { text, target }
    showQueue([...waiting.current, { id: ++queueId.current, ...request }])
    return true
  }

  useEffect(() => {
    const first = start.request
    if (first === undefined || sentOnce.current || (online && loaded === undefined)) return
    let live = true
    queueMicrotask(() => {
      if (!live || sentOnce.current) return
      sentOnce.current = true
      if (!online || !ask(first)) setDraft(first)
      clearFirstRequest()
    })
    return () => {
      live = false
    }
  }, [loaded, online, start.request])

  function retry(request?: string) {
    if (busy || blocked !== undefined) return
    const now = latest.current
    const last = now.exchanges.at(-1)
    if (
      last?.files !== undefined &&
      now.openingSources === undefined &&
      (now.requestAt === undefined || now.requestAt === now.history.length)
    ) {
      setDraft(last.asked)
      setFileError(airaCopy.reattachFiles)
      field.current?.focus()
      return
    }
    toLatest()
    void run((chat, options) => retryAira(chat, options, request))
  }

  function resume() {
    if (busy || stopper.current !== null || !online || blocked !== undefined) return
    toLatest()
    void run(resumeAira)
  }

  function offerNotifications() {
    history.remember(latest.current, true)
    requestNotification?.()
  }

  function send() {
    if (readingFiles.current === null && ask(draft, target, files)) {
      setDraft("")
      clearFiles()
    }
  }

  function clearFiles() {
    readingFiles.current = null
    setFiles([])
    setReading(false)
    setFileError(undefined)
  }

  function removeFile(index: number) {
    setFiles((before) => before.filter((_, at) => at !== index))
    setFileError(undefined)
    field.current?.focus()
  }

  async function attach(picked: readonly File[]) {
    if (picked.length === 0 || readingFiles.current !== null || blocked !== undefined || working) return
    setReading(true)
    setFileError(undefined)
    field.current?.focus()
    const read = readAttachments(files, picked)
    readingFiles.current = read
    const { files: next, refusal } = await read
    if (readingFiles.current !== read) return
    readingFiles.current = null
    setFiles(next)
    setFileError(refusal === undefined ? undefined : airaCopy.fileRefusal[refusal])
    setReading(false)
  }

  async function undo(exchange: number, focus = true) {
    setUndoing(true)
    const now = latest.current
    const settled = { ...now, exchanges: now.exchanges.map((each) => settledByRuns(each, undoneRun)) }
    const next = await undoExchange(settled, exchange, undoRun)
    setUndoing(false)
    if (next === undefined) return false
    returnToComposer.current = focus && document.activeElement === document.body
    shown(next)
    return next.exchanges[exchange]?.end === "undone"
  }

  function newChat() {
    clearFiles()
    setActivity(undefined)
    showQueue([])
    history.start()
    display({ ...airaChat(deck), usage: latest.current.usage })
  }

  function newChatFromCard() {
    returnToComposer.current = true
    newChat()
  }

  function pick(id: string) {
    if (busy) return
    const picked = history.pick(id)
    if (picked === undefined) return
    setActivity(undefined)
    showQueue([])
    setDraft("")
    clearFiles()
    shown({ ...picked, usage: latest.current.usage })
  }

  const agent = (
    <div ref={panel} className="relative flex min-h-0 flex-1 flex-col" hidden={hidden} data-aira-panel {...transfer}>
      <div data-slot="conversation-head" className="flex h-11 shrink-0 items-center justify-between gap-2 pr-3 pl-3">
        <span className="flex min-w-0 flex-1">
          <AiraHistoryMenu
            title={title}
            asked={asked}
            chats={history.chats}
            openId={history.openId}
            now={now()}
            disabled={busy}
            onPick={pick}
          />
        </span>
        <span className="flex shrink-0 items-center gap-0.5">
          {usage === null ? (
            <span aria-hidden="true" className="size-6" />
          ) : (
            <Popover
              onOpenChange={(open) => {
                if (open) refreshUsage()
              }}
            >
              <PopoverTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={productCopy.usageTitle}
                    className={cn("size-6 rounded-[var(--shape-control)] data-popup-open:bg-line", headControl)}
                  />
                }
              >
                <UsageRing fraction={usagePercent(usage) / 100} />
              </PopoverTrigger>
              <UsagePop usage={usage} />
            </Popover>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={cn("size-7 rounded-md text-quiet", headControl)}
            aria-label={airaCopy.newChat}
            disabled={empty || busy}
            onClick={newChat}
          >
            <EditorIcon name="pen" size={15} />
          </Button>
        </span>
      </div>
      {empty ? (
        <AiraWelcome
          notOffered={notOffered}
          context={target !== undefined ? "selection" : hasSlides ? "deck" : "empty"}
          onStarter={(text) => {
            setDraft(text)
            field.current?.focus()
          }}
        />
      ) : (
        <div className="relative flex min-h-0 flex-1 flex-col">
          <Conversation
            ref={viewport}
            onScroll={onScroll}
            tabIndex={0}
            aria-label={productCopy.agentName}
            aria-relevant="additions"
            aria-busy={working && !answering}
            className="overflow-y-auto outline-hidden"
          >
            <ConversationContent ref={content} className="pb-4">
              {chat.exchanges.map((exchange, index) => (
                <ExchangeView
                  key={index}
                  exchange={settledByRuns(exchange, undoneRun)}
                  resets={usage?.resets}
                  runSlides={runSlides}
                  onExpandOutline={readHere}
                  phase={index === chat.exchanges.length - 1 ? activity?.phase : undefined}
                  activeTool={index === chat.exchanges.length - 1 ? activity?.tool : undefined}
                  slow={slow && index === chat.exchanges.length - 1}
                  onNewChat={busy ? undefined : newChatFromCard}
                  onUndo={busy ? undefined : () => void undo(index)}
                  onAnswer={answering && index === chat.exchanges.length - 1 ? answer : undefined}
                  onResume={
                    index === chat.exchanges.length - 1 && !busy && online && blocked === undefined ? resume : undefined
                  }
                  onRetry={
                    index === chat.exchanges.length - 1 && retryable(exchange) && !busy && blocked === undefined
                      ? retry
                      : undefined
                  }
                />
              ))}
            </ConversationContent>
          </Conversation>
          <ConversationScrollButton label={airaCopy.latest} shown={away} onClick={toLatest} />
        </div>
      )}
      <div role="status" className="sr-only">
        {activity === undefined || answering
          ? ""
          : `${productCopy.agentName}. ${airaActivityCopy[activity.phase]}${working && slow ? `. ${airaCopy.slow}` : ""}`}
      </div>
      <AiraQueue
        queued={queued}
        onRemove={takeQueued}
        onSend={busy || blocked !== undefined ? undefined : sendQueued}
      />
      <AiraComposer
        target={target}
        onRemoveTarget={() => {
          setDismissal({ key: selectedKey, dismissed: true })
          field.current?.focus()
        }}
        answering={answering}
        plan={
          working && last.run !== undefined ? (
            <AiraPlanDock
              run={last.run}
              slides={runSlides}
              checking={checking}
              onNotify={
                isLongRun(last.run) && history.current?.notifyAsked !== true && requestNotification !== undefined
                  ? offerNotifications
                  : undefined
              }
            />
          ) : null
        }
        draft={draft}
        working={working}
        blocked={blocked}
        field={field}
        files={files.map(({ details }) => details)}
        reading={reading}
        dropping={dropping}
        fileError={fileError}
        onFiles={(picked) => void attach(picked)}
        onRemove={removeFile}
        onFocusChange={(focused) => {
          inComposer.current = focused
        }}
        onDraft={setDraft}
        onSend={send}
        onStop={() => stopper.current?.abort()}
      />
    </div>
  )
  return agent
}
