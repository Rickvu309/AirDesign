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
import { type UndoRun, undoExchange } from "@/aira/aira-undo"
import { airaActivityAfter, airaActivityCopy, type ReplyActivity } from "@/aira/aira-activity"
import { AiraPlanDock } from "@/aira/aira-plan-dock"
import { AiraComposer } from "@/aira/aira-composer"
import { Asked } from "@/aira/aira-asked"
import { ExchangeView, UsagePop, retryable } from "@/aira/aira-reply"
import { resetsWhen, usagePercent } from "@/aira/aira-usage"
import { AiraWelcome } from "@/aira/aira-welcome"
import { chatTitle } from "@/aira/aira-history"
import { deviceChats, useChatHistory, type ChatStore } from "@/aira/aira-history-hook"
import { AiraHistoryMenu } from "@/aira/aira-history-menu"
import { signInAddress } from "@/account/sign-in-address"
import { useWeekUsage, type UsageLoad } from "@/aira/usage-load"
import { clearFirstRequest } from "@/lib/first-request"
import { readAttachments, type Attachment } from "@/aira/aira-attachments"

export type AiraStart = {
  readonly chat?: AiraChat
  readonly draft?: string
  readonly files?: readonly Attachment[]
  readonly request?: string
  readonly usage?: () => Promise<UsageLoad>
}

const longWaitMs = 10_000
const headControl = "outline-hidden active:translate-y-0"

export function AiraPanel({
  deck,
  hidden,
  opened,
  pendingFonts,
  undo: undoRun,
  online = true,
  now = Date.now,
  mint = () => crypto.randomUUID(),
  store = deviceChats,
  start = {},
  undoneRun = () => undefined,
  onWorking,
}: {
  deck: string
  hidden: boolean
  opened?: () => Promise<unknown>
  pendingFonts?: () => readonly string[]
  undo: UndoRun
  online?: boolean
  now?: () => number
  mint?: () => string
  store?: ChatStore
  start?: AiraStart
  undoneRun?: (run: string) => boolean | undefined
  onWorking?: (working: boolean) => void
}) {
  const [chat, setChat] = useState(() => start.chat ?? airaChat(deck))
  const [draft, setDraft] = useState(start.draft ?? "")
  const [files, setFiles] = useState(start.files ?? [])
  const [reading, setReading] = useState(false)
  const [fileError, setFileError] = useState<string>()
  const [dropping, setDropping] = useState(false)
  const readingFiles = useRef<ReturnType<typeof readAttachments> | null>(null)
  const dragDepth = useRef(0)
  const [queued, setQueued] = useState<readonly string[]>([])
  const [undoing, setUndoing] = useState(false)
  const [settling, setSettling] = useState(false)
  const [slow, setSlow] = useState(false)
  const [activity, setActivity] = useState<ReplyActivity>()
  const latest = useRef(chat)
  const waiting = useRef<string[]>([])
  const stopper = useRef<AbortController | null>(null)
  const finishing = useRef<Promise<AiraChat | undefined>>(Promise.resolve(undefined))
  const field = useRef<HTMLTextAreaElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const inComposer = useRef(false)
  const returnToComposer = useRef(false)
  const sentOnce = useRef(false)
  const last = chat.exchanges.at(-1)
  const latestExchange = last === undefined ? undefined : settledByRuns(last, undoneRun)
  const working = last?.end === "working"
  const busy = working || settling || undoing
  useEffect(() => {
    onWorking?.(working)
  }, [working, onWorking])
  const { usage, available, loaded, refresh: refreshUsage } = useWeekUsage(chat.usage, online, start.usage)
  const limit = last?.end === "out-of-usage" && usage !== null ? airaBackOn(resetsWhen(usage.resets)) : undefined
  const notOffered = !available || last?.end === "country"
  const blocked = notOffered ? airaCopy.unavailable : last?.end === "malformed" ? airaCopy.malformedBlocked : limit
  const empty = chat.exchanges.length === 0
  const asked = chat.exchanges[0]?.asked || chat.exchanges[0]?.files?.[0]?.name
  const { viewport, content, away, toLatest, onScroll } = useConversationFollow(empty)
  const history = useChatHistory({
    deck,
    now,
    mint,
    store,
    onRestore: display,
    empty: () => latest.current.exchanges.length === 0,
  })
  const title = history.current?.title ?? (asked === undefined ? airaCopy.chatsTitle : chatTitle(asked))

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

  function takeQueued(): string | undefined {
    const text = waiting.current.splice(0).join("\n")
    setQueued([])
    return text === "" ? undefined : text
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
      },
      onToolStart: ({ id, name }) => {
        if (stopper.current === controller)
          setActivity((previous) => airaActivityAfter(previous, { type: "running", id, name }))
      },
      added: takeQueued,
      after: finishing.current,
      ...(opened === undefined ? {} : { opened: opened() }),
      ...(pendingFonts === undefined ? {} : { pendingFonts }),
    })
    finishing.current = asking
    const done = await asking.finally(() => clearTimeout(timer))
    if (done.exchanges.at(-1)?.end === "stopped") refreshUsage()
    if (stopper.current !== controller) return
    stopper.current = null
    setSettling(false)
    shown(done)
    const end = done.exchanges.at(-1)?.end
    if (end === "signed-out") {
      window.location.assign(signInAddress(window.location))
      return
    }
    const left = takeQueued()
    if (left === undefined) return
    if (end === "done") void run((chat, options) => askAira(chat, left, options))
    else setDraft((now) => (now === "" ? left : `${left}\n${now}`))
  }

  function ask(said: string, sources: readonly Attachment[] = []) {
    const text = said.trim()
    if ((text === "" && sources.length === 0) || blocked !== undefined || undoing) return false
    toLatest()
    if (!working) {
      void run((chat, options) => askAira(chat, text, options, sources))
      return true
    }
    if (sources.length > 0) return false
    waiting.current.push(text)
    setQueued([...waiting.current])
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

  function send() {
    if (readingFiles.current === null && ask(draft, files)) {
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
    waiting.current = []
    setQueued([])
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
    waiting.current = []
    setQueued([])
    setDraft("")
    clearFiles()
    shown({ ...picked, usage: latest.current.usage })
  }

  const agent = (
    <div
      ref={panel}
      className="relative flex min-h-0 flex-1 flex-col"
      hidden={hidden}
      data-aira-panel
      onDragEnter={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return
        dragDepth.current += 1
        if (blocked === undefined && !working && !reading) setDropping(true)
      }}
      onDragLeave={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return
        dragDepth.current = Math.max(0, dragDepth.current - 1)
        if (dragDepth.current === 0) setDropping(false)
      }}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return
        event.preventDefault()
        event.dataTransfer.dropEffect = blocked === undefined && !working && !reading ? "copy" : "none"
      }}
      onDrop={(event) => {
        if (event.dataTransfer.files.length === 0) return
        event.preventDefault()
        event.stopPropagation()
        dragDepth.current = 0
        setDropping(false)
        void attach(Array.from(event.dataTransfer.files))
      }}
      onPaste={(event) => {
        const pasted = Array.from(event.clipboardData.files)
        if (pasted.length === 0) return
        event.preventDefault()
        event.stopPropagation()
        void attach(pasted)
      }}
    >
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
          {usage === null ? null : (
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
        <AiraWelcome notOffered={notOffered} />
      ) : (
        <div className="relative flex min-h-0 flex-1 flex-col">
          <Conversation
            ref={viewport}
            onScroll={onScroll}
            tabIndex={0}
            aria-label={productCopy.agentName}
            aria-relevant="additions"
            aria-busy={working}
            className="overflow-y-auto outline-hidden"
          >
            <ConversationContent ref={content} className="pb-4">
              {chat.exchanges.map((exchange, index) => (
                <ExchangeView
                  key={index}
                  exchange={settledByRuns(exchange, undoneRun)}
                  resets={usage?.resets}
                  phase={index === chat.exchanges.length - 1 ? activity?.phase : undefined}
                  activeTool={index === chat.exchanges.length - 1 ? activity?.tool : undefined}
                  slow={slow && index === chat.exchanges.length - 1}
                  onNewChat={busy ? undefined : newChatFromCard}
                  onUndo={busy ? undefined : () => void undo(index)}
                  onRetry={
                    index === chat.exchanges.length - 1 && retryable(exchange) && !busy && blocked === undefined
                      ? retry
                      : undefined
                  }
                />
              ))}
              {queued.map((text, index) => (
                <Asked key={index} text={text} />
              ))}
            </ConversationContent>
          </Conversation>
          <ConversationScrollButton label={airaCopy.latest} shown={away} onClick={toLatest} />
        </div>
      )}
      <div role="status" className="sr-only">
        {activity === undefined
          ? ""
          : `${productCopy.agentName}. ${airaActivityCopy[activity.phase]}${working && slow ? `. ${airaCopy.slow}` : ""}`}
      </div>
      <AiraComposer
        plan={
          latestExchange?.run === undefined || latestExchange.end === "undone" ? null : (
            <AiraPlanDock key={`${history.openId}-${String(chat.exchanges.length)}`} run={latestExchange.run} />
          )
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
