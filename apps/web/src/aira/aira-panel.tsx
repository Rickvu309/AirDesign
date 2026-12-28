import { useEffect, useRef, useState } from "react"
import { AiraExchanges } from "@/aira/aira-exchanges"
import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation"
import { useConversationFollow } from "@/components/ai-elements/conversation-follow"
import { airaBackOn, airaCopy, airaFileCopy } from "@/copy/aira-copy"
import { productCopy } from "@/copy/product-copy"
import { airaChat, askAira, retryAira, type AiraChat, type AskOptions } from "@/aira/aira-loop"
import { settledChat } from "@/aira/aira-settled"
import { resumeAira } from "@/aira/aira-resume"
import { takeBackRuns, type UndoRun, undoExchange } from "@/aira/aira-undo"
import { airaActivityAfter, airaActivityCopy, type ReplyActivity } from "@/aira/aira-activity"
import { useWatched, type RunSlides } from "@/aira/aira-run-views"
import { AiraPlanDock } from "@/aira/aira-plan-dock"
import { AiraComposer } from "@/aira/aira-composer"
import { AiraQueue, type QueuedRequest } from "@/aira/aira-queue"
import type { AiraRequest, AiraTarget } from "@/aira/aira-target"
import { useTargetUntilDismissed } from "@/aira/use-target-until-dismissed"
import { resetsWhen } from "@/aira/aira-usage"
import { AiraWelcome, type WelcomePlace } from "@/aira/aira-welcome"
import { AiraIdeas, AiraOpeningHead, useOpening } from "@/aira/aira-opening"
import { cn } from "@/lib/class-names"
import { AiraPanelHead } from "@/aira/aira-panel-head"
import { AiraStage } from "@/aira/aira-stage/aira-stage"
import { airaScene } from "@/aira/aira-scene"
import { chatTitle } from "@/aira/aira-chat-title"
import { deviceChats, useChatHistory, type ChatStore } from "@/aira/aira-history-hook"
import type { ShownRuns } from "@/aira/agent-runs-group"
import { signInAddress } from "@/account/sign-in-address"
import { useWeekUsage } from "@/aira/usage-load"
import { clearFirstRequest, notePicturesComing } from "@/lib/first-request"
import { useAiraFileDrop } from "@/aira/use-aira-file-drop"
import type { Attachment } from "@/aira/aira-attachments"
import { useHeldSend } from "@/aira/use-held-send"
import { useAiraFiles } from "@/aira/use-aira-files"
import { useBroughtFiles } from "@/aira/use-brought-files"
import { askToNotify, canAskToNotify, isLongRun, notifyFinished } from "@/aira/aira-notice"
import { useKeptDraft, useLostPictures } from "@/aira/aira-draft"
import { useOpenProduct } from "@/lib/open-product"
import type { AiraStart } from "@/aira/aira-start"
import { airaNow, makingShots, useAiraNow, useAiraRemote, type AiraReach } from "@/aira/aira-remote"

export function AiraPanel({
  deck,
  hidden,
  opened,
  pendingFonts,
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
  welcome = "centered",
  onFinishedAway,
  runs,
  remote,
  onNow,
  starter,
  suggestions,
  photos,
  opening,
  pointing,
}: {
  deck: string
  hidden: boolean
  opened?: () => Promise<unknown>
  pendingFonts?: () => readonly string[]
  changedSlides?: AskOptions["changedSlides"]
  undo: UndoRun
  online?: boolean
  now?: () => number
  mint?: () => string
  store?: ChatStore
  start?: AiraStart
  undoneRun?: (run: string) => boolean | undefined
  runSlides?: RunSlides
  onWorking?: (working: boolean, on?: AiraTarget) => void
  target?: AiraTarget | undefined
  hasSlides?: boolean
  welcome?: WelcomePlace
  onFinishedAway?: () => void
  runs?: ShownRuns
} & AiraReach) {
  const product = useOpenProduct()
  const [chat, setChat] = useState(() => start.chat ?? airaChat(deck))
  const [draft, setDraft] = useKeptDraft(deck, start.draft)
  const attached = useAiraFiles(start.files ?? [], () => field.current?.focus())
  const [queued, setQueued] = useState<readonly QueuedRequest[]>(start.queued ?? [])
  const { target, dismiss, pinned, sent } = useTargetUntilDismissed(selected ?? start.target, pointing)
  const [undoing, setUndoing] = useState(false)
  const [settling, setSettling] = useState(false)
  const [activity, setActivity] = useState<ReplyActivity | undefined>(start.activity)
  const [dealtAt, setDealtAt] = useState<number>()
  const [checking, setChecking] = useState<string>()
  const latest = useRef(chat)
  const waiting = useRef<readonly QueuedRequest[]>(start.queued ?? [])
  const queueId = useRef(start.queued?.length ?? 0)
  const answerer = useRef<{ id: string; resolve: (text: string) => void } | undefined>(undefined)
  const stopper = useRef<AbortController | null>(null)
  const finishing = useRef<Promise<AiraChat | undefined>>(Promise.resolve(undefined))
  const taking = useRef<Promise<AiraChat | undefined>>(finishing.current)
  const field = useRef<HTMLTextAreaElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const inComposer = useRef(false)
  const returnToComposer = useRef(false)
  const sentOnce = useRef(false)
  useWatched(runSlides?.subscribe, () =>
    chat.exchanges.flatMap(({ runs }) => runs.map((run) => String(undoneRun(run)))).join(" "),
  )
  const last = chat.exchanges.at(-1)
  const working = last?.end === "working"
  const busy = working || settling || undoing
  const lastStep = last?.steps.at(-1)
  const answering = working && lastStep?.kind === "question" && lastStep.answer === undefined
  const workingOn = working && !answering ? last.target : undefined
  useEffect(() => {
    onWorking?.(working, workingOn)
  }, [working, workingOn, onWorking])
  const {
    usage,
    available,
    off: offHere,
    loaded,
    refresh: refreshUsage,
  } = useWeekUsage(chat.usage, online, start.usage)
  const limited = last?.end === "out-of-usage" || last?.end === "newcomers"
  const limit = limited && usage !== null ? airaBackOn(resetsWhen(usage.resets)) : undefined
  const off = offHere || last?.end === "off"
  const notOffered = !available || last?.end === "country"
  const blocked = off
    ? airaCopy.offHereBlocked
    : notOffered
      ? airaCopy.unavailable
      : last?.end === "malformed"
        ? airaCopy.malformedBlocked
        : limit
  useAiraNow(
    {
      ...airaNow(chat.exchanges, answering, !busy && queued.length === 0),
      closed: off || notOffered,
      busy,
      making: makingShots(chat),
    },
    onNow,
  )
  const { coming, attach } = useBroughtFiles(photos, attached, blocked === undefined && !working, () => release())
  const { dropping, transfer } = useAiraFileDrop(blocked === undefined && !working && !attached.reading, attach)
  const empty = chat.exchanges.length === 0
  const open = empty && !off && !notOffered ? opening : undefined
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
  const title = history.current?.title ?? (asked === undefined ? airaFileCopy[product].chatsTitle : chatTitle(asked))
  const requestNotification = start.requestNotification ?? (canAskToNotify() ? askToNotify : undefined)

  const malformed = last?.end === "malformed"

  useEffect(() => () => stopper.current?.abort(), [])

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
    const asking = start(latest.current, {
      product,
      signal: controller.signal,
      show: (next, event) => {
        if (stopper.current !== controller) return
        display(next)
        history.follow(next, event)
        if (event !== undefined) setActivity((previous) => airaActivityAfter(previous, event))
        if (event?.type === "end" && event.end === "done" && document.hidden && isLongRun(next.exchanges.at(-1)?.run)) {
          onFinishedAway?.()
          notifyFinished()
        }
        if (event?.type === "ask" || event?.type === "retry") {
          setChecking(undefined)
          setDealtAt(undefined)
        }
        if (event?.type === "end") setDealtAt(next.exchanges.length - 1)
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
      ...(changedSlides === undefined ? {} : { changedSlides }),
      conversation: history.conversation,
    })
    finishing.current = asking
    const done = await asking
    if (done.exchanges.at(-1)?.end === "stopped") void refreshUsage()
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

  const tray = open === undefined ? undefined : photos?.tray
  const chips = !tray ? attached.files : attached.files.filter(({ origin }) => origin === undefined)
  const opensLater = useOpening(open, history.read, welcome === "docked" ? undefined : field)
  const prefill = (text: string) => {
    setDraft(text)
    field.current?.focus()
  }
  const { held, hold, release } = useHeldSend(coming || attached.reading, submit)
  useLostPictures(deck, () => attached.setError(airaCopy.addPicturesAgain))
  useAiraRemote(remote, {
    ask,
    attach: (files) => void attach(files),
    release,
    setDraft,
    field,
    stopper,
    ready,
    takeBack,
  })

  function retry(request?: string) {
    if (busy || blocked !== undefined) return
    const now = latest.current
    const last = now.exchanges.at(-1)
    if (
      last?.files !== undefined &&
      now.openingSources === undefined &&
      (now.requestAt === undefined || now.requestAt === now.history.length)
    ) {
      prefill(last.asked)
      attached.setError(airaCopy.reattachFiles)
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

  function submit(about = [pinned()] as const) {
    if (attached.settled() && ask(draft, about[0], attached.files)) {
      if (!answering) sent(about[0])
      setDraft("")
      attached.clear()
      notePicturesComing(deck, false)
    }
  }

  const undone = (exchange: number, focus = true) => (taking.current = taken(exchange, focus))

  async function taken(exchange: number, focus: boolean) {
    setUndoing(true)
    const next = await undoExchange(settledChat(latest.current, undoneRun), exchange, undoRun)
    setUndoing(false)
    if (next === undefined) return undefined
    returnToComposer.current = focus && document.activeElement === document.body
    shown(next)
    return next
  }

  const undo = async (exchange: number, focus = true) =>
    (await undone(exchange, focus))?.exchanges[exchange]?.end === "undone"

  async function ready() {
    const now = () => airaNow(latest.current.exchanges, false, true)
    if (now().end !== "working") await Promise.all([finishing.current, taking.current])
    return now()
  }

  async function takeBack(runs: readonly string[]) {
    if ((await ready()).end === "working") return "working"
    return takeBackRuns(latest.current, runs, undoRun, (exchange) => undone(exchange, false))
  }

  function newChat() {
    release()
    attached.clear()
    setActivity(undefined)
    setDealtAt(undefined)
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
    release()
    setActivity(undefined)
    setDealtAt(undefined)
    showQueue([])
    setDraft("")
    attached.clear()
    shown({ ...picked, usage: latest.current.usage })
  }

  return (
    <div
      ref={panel}
      className={cn(
        "relative flex min-h-0 flex-1 flex-col",
        open !== undefined && "justify-center-safe overflow-y-auto py-20",
        opensLater && "invisible",
      )}
      hidden={hidden}
      data-aira-panel
      {...transfer}
    >
      <AiraPanelHead
        floating={open !== undefined}
        title={title}
        asked={asked}
        chats={history.chats}
        openId={history.openId}
        now={now()}
        busy={busy}
        empty={empty}
        usage={usage}
        runs={runs}
        onPick={pick}
        onUsage={() => void refreshUsage()}
        onNewChat={newChat}
      />
      {open !== undefined ? (
        <AiraOpeningHead {...open} />
      ) : empty ? (
        <AiraWelcome
          off={off}
          notOffered={notOffered}
          context={target !== undefined ? "selection" : hasSlides ? "deck" : "empty"}
          place={welcome}
          starter={starter}
          suggestions={suggestions}
          onStarter={prefill}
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
            <ConversationContent ref={content} className="pb-14">
              <AiraExchanges
                exchanges={chat.exchanges}
                activity={activity}
                resets={usage?.resets}
                runSlides={runSlides}
                dealtAt={dealtAt}
                busy={busy}
                answering={answering}
                online={online}
                blocked={blocked !== undefined}
                undoneRun={undoneRun}
                onExpandOutline={readHere}
                onNewChat={newChatFromCard}
                onUndo={undo}
                onAnswer={answer}
                onResume={resume}
                onRetry={retry}
              />
            </ConversationContent>
          </Conversation>
          <div aria-hidden="true" data-aira-wings />
          <ConversationScrollButton label={airaCopy.latest} shown={away} onClick={toLatest} />
        </div>
      )}
      <div role="status" className="sr-only">
        {activity === undefined || answering ? "" : `${productCopy.agentName}. ${airaActivityCopy[activity.phase]}`}
      </div>
      <AiraQueue
        queued={queued}
        onRemove={takeQueued}
        onSend={busy || blocked !== undefined ? undefined : sendQueued}
      />
      <AiraComposer
        opening={open}
        target={target}
        onRemoveTarget={() => {
          dismiss()
          field.current?.focus()
        }}
        answering={answering}
        plan={
          working && last.run !== undefined ? (
            <AiraPlanDock
              run={last.run}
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
        tray={tray?.((gone) => {
          release()
          attached.forget(gone)
        })}
        carrying={attached.files.length > 0}
        files={chips.map(({ details }) => details)}
        reading={attached.reading}
        holding={held}
        dropping={dropping}
        recordings={photos !== undefined}
        fileError={attached.error}
        onFiles={(picked) => void attach(picked)}
        onRemove={(index) => {
          release()
          attached.remove(attached.files.indexOf(chips[index]!))
        }}
        onFocusChange={(focused) => {
          inComposer.current = focused
        }}
        onDraft={(text) => {
          release()
          setDraft(text)
        }}
        onSend={() => (coming && !working ? hold([pinned()]) : submit())}
        onStop={() => stopper.current?.abort()}
      />
      {open === undefined ? null : <AiraIdeas ideas={open.ideas} shown={draft === ""} onPick={prefill} />}
      <AiraStage scene={airaScene(chat, activity, answering, draft)} />
    </div>
  )
}
