import type { AgentOp, EditRefusal } from "@airdesign/catalog"
import { slideListCopy } from "./slide-list-copy.ts"

type StepWords = {
  readonly working: string
  readonly done: string
  readonly refused: string
  readonly stopped: string
}

export const airaStepWords: Readonly<Record<AgentOp, StepWords | null>> = {
  send_feedback: {
    working: "Sending feedback",
    done: "Sent feedback",
    refused: "Couldn't send feedback",
    stopped: "Stopped sending feedback",
  },
  execute: {
    working: "Working on slides",
    done: "Worked on slides",
    refused: "Couldn't change slides",
    stopped: "Stopped working on slides",
  },
  get_app_state: {
    working: "Listing your decks",
    done: "Listed your decks",
    refused: "Couldn't list your decks",
    stopped: "Stopped listing your decks",
  },
  read_skill: {
    working: "Reading a design guide",
    done: "Read a design guide",
    refused: "Couldn't read the design guide",
    stopped: "Stopped reading the design guide",
  },
  get_style: {
    working: "Looking up styles",
    done: "Looked up styles",
    refused: "Couldn't look up styles",
    stopped: "Stopped looking up styles",
  },
  stop_run: null,
  undo_run: {
    working: "Undoing the run",
    done: "Undid the run",
    refused: "Unable to undo the run",
    stopped: "Stopped undoing the run",
  },
}

export const airaRedoRunWords: StepWords = {
  working: "Restoring the run",
  done: "Restored the run",
  refused: "Unable to restore the run",
  stopped: "Stopped restoring the run",
}

export const airaOtherStepWords: StepWords = {
  working: "Working on the deck",
  done: "Worked on the deck",
  refused: "Couldn't finish a step",
  stopped: "Stopped a step",
}

const oddForm = "Aira asked for this change in a form AirDesign doesn't take."
const unsaved = "AirDesign couldn't save this change. Try again."

export const airaRefusalWords: Readonly<Record<EditRefusal | "unreached", string>> = {
  stale: "You or another agent changed the deck after Aira read it.",
  "person-protected": "You edited that layer while Aira was working, so Aira left it as you made it.",
  person: "Only you can let more people see a deck. Use Share in the editor.",
  "run-fenced": "Another request is holding that layer.",
  limit: "The deck is at its size limit, or the text is too long.",
  dead: "That layer is no longer in the deck.",
  present: "That layer is already in the deck.",
  kind: "That layer can't take this change.",
  "last-slide": slideListCopy.lastSlide,
  deck: "Aira couldn't find this deck.",
  owner: "This deck belongs to another account.",
  deleted: "This deck was deleted.",
  base: oddForm,
  batch: oddForm,
  field: oddForm,
  payload: unsaved,
  store: unsaved,
  fonts: "Aira couldn’t remove auto layout until the text could be measured.",
  full: "Aira couldn’t save this step because this account is full. Move decks you no longer need to Trash, delete them for good, then try again.",
  unreached: "Aira lost its connection during this step. Check your connection and try again.",
}

export function airaKeptLayerName(name: string): string {
  return `“${name}”`
}

export function airaBackOn(when: string): string {
  return `Available again ${when}`
}

export function airaNewcomersBodyOn(when: string): string {
  return `New accounts can ask again ${when}. Until then, edit the deck yourself or with an agent you connect.`
}

export function airaHistoryNameOf(title: string): string {
  return `${title}, chat history`
}

export function airaChatsKeptOf(count: number): string {
  return `This device keeps your last ${new Intl.NumberFormat("en").format(count)} chats.`
}

const englishNumber = new Intl.NumberFormat("en")
const englishPlural = new Intl.PluralRules("en")

export const airaCopy = {
  rowsLeft: (left: number, total: number) => `${String(left)} of ${String(total)} left`,
  buildPaused: "Build paused",
  continueBuilding: "Continue building",
  notifyWhenDone: "Notify me when done",
  finished: "Aira finished",
  finishedTab: (title: string) => `Aira finished: ${title}`,
  targetSlide: (number: number) => `Slide ${String(number)}`,
  targetSlides: (count: number) => `${String(count)} slides`,
  targetLayers: (count: number, slide: number) =>
    `${String(count)} ${count === 1 ? "layer" : "layers"} on slide ${String(slide)}`,
  removeTarget: "Remove selection from request",
  queued: "Queued",
  pickedUp: "Picked up",
  removeQueued: "Remove queued message",
  sendQueued: "Send queued message",
  useJudgment: "Use your judgment",
  answerAira: "Type your answer",
  answer: "Answer",
  starters: {
    empty: ["Draft a deck from my notes", "Outline a project update", "Create a pitch deck"],
    deck: ["Review the flow of this deck", "Unify the slide design", "Draft presenter notes"],
    selection: ["Make this clearer", "Simplify the layout", "Improve the visual hierarchy"],
  },
  rowLeftReason: (reason: string) => (reason === "not finished" ? "Not finished" : reason),
  plan: "Plan",
  planTitle: (total: number) =>
    englishPlural.select(total) === "one" ? "Plan: 1 slide" : `Plan: ${englishNumber.format(total)} slides`,
  planBrief: (audience: string, style: string) => `${audience}, ${style}`,
  showAllRows: (total: number) => `Show all ${String(total)}`,
  showFewerRows: "Show fewer",
  buildingSlides: (current: number, total: number) => `Building ${String(current)} of ${String(total)}`,
  checkingSlide: (number: number) => `Checking slide ${String(number)}`,
  checkedProgress: "Slides checked",
  slidesChecked: (checked: number) => (checked === 1 ? "1 slide checked" : `${String(checked)} slides checked`),
  runVerdict: (checked: number, total: number, looked: number) => {
    const slides = englishPlural.select(total) === "one" ? "slide" : "slides"
    const counted =
      checked === 0
        ? `No ${slides} checked`
        : checked === total
          ? total === 1
            ? "1 slide checked"
            : `All ${englishNumber.format(total)} slides checked`
          : `${englishNumber.format(checked)} of ${englishNumber.format(total)} ${slides} checked`
    if (checked === 0) return counted
    if (looked >= checked) return `${counted} and looked at`
    return `${counted}, ${looked === 0 ? "none" : englishNumber.format(looked)} looked at`
  },
  changedSlide: (number: number) => `Slide ${String(number)}`,
  showReply: "Show Aira's reply",
  hideReply: "Hide Aira's reply",
  stepsDone: (count: number) => (englishPlural.select(count) === "one" ? "step done" : "steps done"),
  stamp: "OK",
  runSummary: "Run summary",
  stoppedBeforeCheck: "Stopped before this slide was checked.",
  uncheckedSlide: "This slide was not checked.",
  checkFailed: "This slide did not pass its check.",
  noChecksPassed: (total: number) =>
    englishPlural.select(total) === "one" ? "The slide did not pass its check" : "No slides passed their check",
  slideProblems: (count: number) =>
    englishPlural.select(count) === "one"
      ? "1 layout problem was found on this slide."
      : `${englishNumber.format(count)} layout problems were found on this slide.`,
  untitledSlide: "Untitled slide",
  openRunSlide: (number: number) => `Open slide ${String(number)}`,
  rowState: { planned: "Planned", checking: "Checking", done: "Done", left: "Not finished" },
  askAira: "Ask Aira",
  send: "Send",
  attachFiles: "Attach files",
  attachedFiles: "Attached files",
  removeFile: (name: string) => `Remove ${name}`,
  readingFiles: "Reading files…",
  reattachFiles: "Attach the original files again to retry.",
  fileRefusal: {
    type: "Choose a PDF, text, Markdown, CSV, PNG, JPEG, or WebP file.",
    size: "Choose a file up to 12 MB.",
    budget: "Choose smaller files or remove a file to make room.",
    count: "Attach up to 5 files per message.",
    "no-text": "Choose a PDF with selectable text.",
    unreadable: "Couldn't read a file. Try a different copy.",
  },
  newChat: "New chat",
  welcome: "Tell Aira what you want to make or change.",
  addToRequest: "Add to your request",
  thinking: "Thinking",
  writing: "Writing a reply",
  runningStep: "Running a step",
  requestStopped: "Request stopped",
  reconnecting: "Connection lost. Reconnecting…",
  latest: "Show latest message",
  declined: "I can't help with that request. Try wording it another way, or ask for something else.",
  noReply: "I stopped without writing a reply. Check the deck, and ask me again if something is missing.",
  failedTitle: "Unable to finish your request",
  stepsFailedTitle: "Unable to finish every step",
  stepsFailedBody: "Aira's reply may describe changes that didn't happen. Try again, or check the slides.",
  failedKept: "Aira's reply didn't come through. Its changes so far are kept. Try again, or undo them.",
  failedNothing: "Aira's reply didn't come through. Nothing in your deck changed. Check your connection and try again.",
  interrupted: {
    overloaded: { title: "Aira is busy right now", hint: "Try again in a moment." },
    "connection-lost": { title: "Connection lost", hint: "Check your connection before trying again." },
    "turn-open": { title: "Another Aira reply is in progress", hint: "Wait for the other reply to finish." },
    "cut-off": { title: "Aira's reply was cut off", hint: "" },
  },
  editsKept: "Aira's edits so far are in the deck.",
  noEdits: "Aira made no edits for this request.",
  editsUnconfirmed: "Check the deck for edits Aira may have made.",
  retry: "Try again",
  continueReply: "Continue request",
  viewUsage: "View usage",
  fixFonts: "Fix fonts",
  missingFontTitle: "Some characters have no matching font",
  shapingTitle: "Auto layout is still on",
  pendingFontTitle: "A font hasn’t loaded",
  offTitle: "Aira is switched off right now",
  newcomersTitle: "Aira is busy for new accounts this week",
  offBody: "Asking again won't change that. You can keep editing this deck yourself.",
  malformedTitle: "Aira couldn't take this chat",
  malformedBody: "Asking again in this chat will fail the same way. Start a new chat and ask there.",
  malformedBlocked: "Start a new chat to ask Aira",
  keptNote: "Its changes so far are kept.",
  offHere: "Aira is off on this server.",
  offHereBody:
    "Whoever runs it can turn Aira on by setting AIRA_ANTHROPIC_KEY. You can keep editing this deck yourself.",
  offHereBlocked: "Aira is off on this server",
  notOffered: "Aira isn't available in your country or region yet.",
  notOfferedBody: "You can keep editing this deck yourself.",
  undoRefused: "Unable to undo. Something Aira changed was changed again after its edit.",
  undone: "Aira's changes from this request are undone.",
  keptKinds: {
    text: "a text layer",
    shape: "a shape",
    path: "a vector",
    picture: "an image",
    icon: "an icon",
    connector: "a line",
    group: "a group",
    frame: "a frame",
  },
  undoFailed: "Unable to undo. Check your connection and try again.",
  unavailable: "Unavailable in your region",
  chatsTitle: "Chats on this deck",
  chatsEmpty: "Your chats with Aira on this deck show here.",
} as const

export function airaFontIssue(issue: {
  kind: "coverage" | "shaping" | "pending"
  characters: string
  layers: readonly string[]
  layerNames: readonly string[]
  shaping?: readonly string[]
}): string {
  const count = issue.layers.length
  const names =
    issue.layerNames.length === count && issue.layerNames.every((name) => name.trim() !== "")
      ? new Intl.ListFormat("en").format(issue.layerNames.map((name) => `“${name}”`))
      : count === 1
        ? "1 text layer"
        : `${new Intl.NumberFormat("en").format(count)} text layers`
  if (issue.kind === "shaping") {
    const found = issue.shaping?.length ? new Intl.ListFormat("en").format(issue.shaping) : "the text"
    return `Aira can’t measure ${found} in ${names}. None of the changes in this edit were applied. You can remove auto layout in the Design panel.`
  }
  if (issue.kind === "pending")
    return `The slide updates when the font for ${names} loads. Try again when the text updates.`
  if (count === 1 && issue.characters !== "")
    return `Aira can switch the font for “${issue.characters}” in ${names} and finish removing auto layout.`
  return `Aira can switch fonts for ${names} and finish removing auto layout.`
}

export const airaFontRequest = (layers: readonly string[], frame: string | undefined) =>
  `The Fix fonts button was clicked. Run the refused airdesign_execute script again with fonts that cover the text on ${layers.join(", ")}. Keep every other operation in the script, including removing auto layout${frame === undefined ? "" : ` from frame ${frame}`}. None of that script landed. Keep the existing edits and the text on layers you are only changing the font for.`

const seenBy = (readers: number | null) =>
  readers === null
    ? "which anyone with the link can see"
    : readers === 0
      ? "which only you can see"
      : englishPlural.select(readers) === "one"
        ? "which 1 other person can see"
        : `which ${englishNumber.format(readers)} other people can see`

type CopySource = { readonly from: string; readonly template: boolean; readonly fromReaders: number }

const sourceOf = (source: CopySource) =>
  `${source.template ? "the template " : ""}${source.from}, ${seenBy(source.fromReaders)}`

type CopyAsk = {
  readonly from: string | null
  readonly template: boolean
  readonly fromReaders: number
  readonly to: string
  readonly readers: number | null
  readonly also?: readonly CopySource[]
  readonly more?: number
}

const othersOf = (ask: CopyAsk) => (ask.also ?? []).length + (ask.more ?? 0)

export const personAskCopy = {
  copy: (ask: CopyAsk) =>
    ask.from === null
      ? `Copy words this chat read from other decks into ${ask.to}, ${seenBy(ask.readers)}?`
      : othersOf(ask) === 0
        ? `Copy words from ${sourceOf({ ...ask, from: ask.from })}, into ${ask.to}, ${seenBy(ask.readers)}?`
        : `Copy words from ${englishNumber.format(1 + othersOf(ask))} decks into ${ask.to}, ${seenBy(ask.readers)}?`,
  copyFrom: (ask: CopyAsk) => {
    if (ask.from === null || othersOf(ask) === 0) return undefined
    const named = [{ ...ask, from: ask.from }, ...(ask.also ?? [])].map(sourceOf)
    const more = ask.more ?? 0
    const listed =
      more === 0 ? [...named.slice(0, -1), `and ${named.at(-1) ?? ""}`] : [...named, `and ${String(more)} more`]
    return `From ${listed.join("; ")}.`
  },
  copyYes: "Copy words",
  copyNo: "Don't copy",
  fetch: (address: string) => `Get the picture at ${address}?`,
  fetchYes: "Get picture",
  fetchNo: "Don't get it",
  copyRefused:
    "The person chose not to copy these words into a deck more people can see, so nothing landed. Tell them you left that deck as it was, and do not copy the words another way.",
  fetchRefused: (address: string) =>
    `The person chose not to let AirDesign get ${address}, so nothing was fetched and nothing landed. Tell them, and use a picture they give you or one already in the deck.`,
} as const
