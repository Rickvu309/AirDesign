export function measureView({ save, holds, sizes, heights, settle, patience }) {
  const words = {
    start: "Measuring this chat app. This takes about two minutes, and you can tap the button meanwhile.",
    open: "Open the larger view",
    send: "Send the test message",
    asked: "What happened to the message?",
    done: "Thank you. Leave this open until it says it is saved.",
    saving: "Measuring and saving…",
    saved: "Everything measured so far is saved.",
    unsaved: "The results could not be saved. Copy them and send them to whoever asked you to run this.",
    copy: "Copy results",
    copied: "Copied",
    selected: "Selected. Copy them with your keyboard or the menu.",
  }
  const outcomes = {
    sent: "It was sent",
    asked: "It asked me first",
    prefilled: "It's in the message box",
    nothing: "Nothing happened",
  }
  const began = performance.now()
  const since = () => Math.round(performance.now() - began)
  const token = () => crypto.randomUUID().slice(0, 8)
  const visit = {
    visit: token(),
    run: null,
    at: new Date().toISOString(),
    browser: navigator.userAgent,
    language: navigator.language,
    touch: navigator.maxTouchPoints,
    framed: { width: innerWidth, height: innerHeight, pixelRatio: devicePixelRatio, origin: location.origin },
    openaiGlobals: Object.keys(window.openai ?? {}),
    partials: { count: 0 },
    contextChanges: [],
    otherContextChanges: 0,
    heard: [],
    holds: {},
    sizes: {},
    heights: {},
  }
  const element = (tag, fields = {}) => Object.assign(document.createElement(tag), fields)
  const panel = document.getElementById("root")
  const status = element("p", { role: "status" })
  const step = element("div", { className: "step" })
  const results = element("textarea", { readOnly: true, rows: 6 })
  results.setAttribute("aria-label", "Results")
  const fallback = element("div", { className: "step", hidden: true })
  const spacer = element("div")
  panel.append(element("h1", { textContent: "AirDesign view probe" }), step, status, fallback, spacer)
  status.textContent = words.saving

  let next = 0
  const waiting = new Map()
  const post = (message) => window.parent.postMessage({ jsonrpc: "2.0", ...message }, "*")
  const ask = (method, params, limit = patience) =>
    new Promise((resolve) => {
      next += 1
      const asked = since()
      const answered = (answer) => resolve({ ms: since() - asked, ...answer })
      waiting.set(next, answered)
      setTimeout(answered, limit, { error: "no answer" })
      post({ id: next, method, params })
    })
  const callTool = (name, args, limit) => ask("tools/call", { name, arguments: args }, limit)
  let large = false
  const fit = () => {
    const height = Math.ceil(panel.getBoundingClientRect().height)
    if (!large) post({ method: "ui/notifications/size-changed", params: { width: innerWidth, height } })
    return height
  }
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const resized = async () => {
    for (let tries = 0; tries < 8; tries += 1) {
      const before = innerHeight
      await pause(settle)
      if (innerHeight === before) return
    }
  }

  const kept = (read) => {
    try {
      return { value: read() }
    } catch (error) {
      return { error: String(error) }
    }
  }
  const storageKey = "airdesign-view-probe"
  visit.survived = {
    localStorage: kept(() => localStorage.getItem(storageKey)),
    sessionStorage: kept(() => sessionStorage.getItem(storageKey)),
    widgetState: kept(() => window.openai?.widgetState ?? null),
  }
  const remember = () => {
    const value = `${visit.run ?? "no run"} ${visit.visit}`
    visit.remembered = {
      localStorage: kept(() => localStorage.setItem(storageKey, value)),
      sessionStorage: kept(() => sessionStorage.setItem(storageKey, value)),
      widgetState: kept(() => void window.openai?.setWidgetState?.({ value })),
    }
  }

  const saveByFetch = () =>
    fetch(save, {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: JSON.stringify(visit),
      signal: AbortSignal.timeout(patience),
    }).then((answer) => (answer.ok ? "saved" : `status ${String(answer.status)}`), String)
  const saveByTool = async () => {
    const { result, error } = await callTool("view_probe_save", { visit })
    return result !== undefined && result.isError !== true ? "saved" : JSON.stringify(error ?? result)
  }
  let unsaved = false
  let saving
  const keepSaving = async () => {
    while (unsaved) {
      unsaved = false
      const byFetch = await saveByFetch()
      visit.savedBy = { ...visit.savedBy, fetch: byFetch }
      if (byFetch !== "saved") {
        const byTool = await saveByTool()
        visit.savedBy.tool = byTool
        if (byTool !== "saved" && !unsaved) return false
      }
      await pause(settle * 2)
    }
    return true
  }
  const note = (fields = {}) => {
    Object.assign(visit, fields)
    results.value = JSON.stringify(visit)
    unsaved = true
    saving ??= keepSaving().then((worked) => {
      saving = undefined
      if (visit.finished === undefined) return
      const said = worked ? words.saved : words.unsaved
      if (status.textContent === said) return
      status.textContent = said
      fit()
    })
    return saving
  }
  window.addEventListener("pagehide", () => {
    if (unsaved || saving !== undefined) navigator.sendBeacon(save, JSON.stringify(visit))
  })

  const button = (label, press, className = "") => {
    const made = element("button", { type: "button", textContent: label, className })
    made.addEventListener("click", press)
    return made
  }
  const showResults = () => {
    const copied = element("span", { role: "status" })
    const copy = button(words.copy, async () => {
      const written = await Promise.resolve()
        .then(() => navigator.clipboard.writeText(results.value))
        .then(() => "written", String)
      if (written !== "written") results.select()
      copied.textContent = written === "written" ? words.copied : words.selected
      void note({ clipboard: written })
    })
    fallback.replaceChildren(results, copy, copied)
    fallback.hidden = false
    fit()
  }

  const spoken = { content: token(), structured: token(), message: token() }
  const askOutcome = () => {
    const choices = Object.entries(outcomes).map(([outcome, label]) =>
      button(label, () => {
        void note({ messageOutcome: outcome })
        step.replaceChildren(element("p", { textContent: words.done }))
      }),
    )
    step.replaceChildren(element("p", { textContent: words.asked }), ...choices)
    fit()
  }
  const sendMessage = async () => {
    askOutcome()
    visit.spoken = spoken
    const shared = {
      content: [{ type: "text", text: `The word in the view's text is ${spoken.content}.` }],
      structuredContent: { structured_word: spoken.structured },
    }
    const sharing = ask("ui/update-model-context", shared).then((answer) => note({ modelContext: answer }))
    await Promise.race([sharing, pause(settle * 5)])
    const run = visit.run ?? "unknown"
    const text = `This is the AirDesign view probe, run ${run}. The view has shared two words with you beside this message. If this chat has a way to read what a view shares, use it first. Then call view_probe_heard with run "${run}", message_word "${spoken.message}", and the content_word and structured_word the view shared. Leave out any word you cannot see. Do not guess.`
    const said = { role: "user", content: [{ type: "text", text }] }
    void note({ message: await ask("ui/message", said, 600_000) })
  }
  const offerMessage = () =>
    step.replaceChildren(
      element("p", { textContent: words.start }),
      button(words.send, () => void sendMessage(), "primary"),
    )
  const openLarger = async () => {
    offerMessage()
    const answer = await ask("ui/request-display-mode", { mode: "fullscreen" })
    large = answer.result?.mode === "fullscreen"
    await resized()
    void note({ larger: { ...answer, width: innerWidth, height: innerHeight } })
  }
  const offerLarger = () =>
    step.replaceChildren(
      element("p", { textContent: words.start }),
      button(words.open, () => void openLarger(), "primary"),
    )

  const runOf = (text) => /\brun-[0-9a-f]{8}\b/.exec(text ?? "")?.[0]
  const withoutLook = ({ styles, ...context } = {}) => ({
    ...context,
    styleVariables: Object.keys(styles?.variables ?? {}).length,
  })
  const hear = {
    "ui/notifications/tool-input-partial": ({ arguments: args }) => {
      const { count, first = since() } = visit.partials
      visit.partials = { count: count + 1, first, last: since(), longest: JSON.stringify(args ?? null).length }
    },
    "ui/notifications/tool-input": ({ arguments: args }) =>
      note({ toolInput: { at: since(), length: JSON.stringify(args ?? null).length } }),
    "ui/notifications/tool-result": (result) => {
      const carried = {
        content: runOf(JSON.stringify(result?.content)),
        structuredContent: runOf(JSON.stringify(result?.structuredContent)),
        meta: runOf(JSON.stringify(result?._meta)),
      }
      visit.run = carried.content ?? carried.structuredContent ?? carried.meta ?? visit.run
      remember()
      void note({ toolResult: { at: since(), fields: Object.keys(result ?? {}), runIn: carried } })
    },
    "ui/notifications/host-context-changed": (change) => {
      if (change?.theme !== undefined) document.documentElement.style.colorScheme = change.theme
      if (change?.displayMode !== undefined) large = change.displayMode === "fullscreen"
      if (change?.displayMode === undefined && change?.containerDimensions === undefined) visit.otherContextChanges += 1
      else visit.contextChanges.push({ at: since(), ...withoutLook(change), width: innerWidth, height: innerHeight })
      if (visit.contextChanges.length > 40) visit.contextChanges.shift()
      void note()
    },
  }
  window.addEventListener("message", ({ source, data }) => {
    if (source !== window.parent || data?.jsonrpc !== "2.0") return
    if (data.method === undefined) {
      waiting.get(data.id)?.({ result: data.result, error: data.error })
      return void waiting.delete(data.id)
    }
    if (visit.heard.length < 100 && data.method !== "ui/notifications/tool-input-partial")
      visit.heard.push({ at: since(), method: data.method })
    hear[data.method]?.(data.params)
    if (data.id !== undefined) {
      post({ id: data.id, result: {} })
      void note()
    }
  })

  const measureHeights = async () => {
    for (const height of heights) {
      if (large) break
      spacer.style.height = `${String(height)}px`
      post({ method: "ui/notifications/size-changed", params: { width: innerWidth, height } })
      await resized()
      if (!large) visit.heights[height] = innerHeight
    }
    spacer.style.height = "0"
    const asked = fit()
    await resized()
    if (!large) visit.heights.fitted = { asked, given: innerHeight }
  }
  const received = ({ ms, result, error }) => ({
    ms,
    error,
    failed: result?.isError,
    fields: Object.keys(result ?? {}),
    text: JSON.stringify(result?.content ?? null).slice(0, 200),
  })
  const measureHolds = () => {
    let queued = 0
    return Promise.all(
      holds.map(async (seconds) => {
        queued += seconds * 1000
        const answer = await callTool("view_probe_hold", { seconds }, queued + patience)
        const { arrived, finished } = answer.result?.structuredContent ?? {}
        visit.holds[seconds] = { ...received(answer), arrived, finished, hidden: document.hidden }
        void note()
      }),
    )
  }
  const measureSizes = async () => {
    for (const characters of sizes) {
      const answer = await callTool("view_probe_size", { characters })
      visit.sizes[characters] = {
        ...received(answer),
        characters: answer.result?.structuredContent?.filler?.length ?? null,
      }
      void note()
    }
  }
  const allowed = (attempt) =>
    Promise.resolve()
      .then(attempt)
      .then(() => "allowed", String)

  const measure = async () => {
    remember()
    void note()
    const opened = await ask("ui/initialize", {
      protocolVersion: "2026-01-26",
      appInfo: { name: "AirDesign view probe", version: "1.0.0" },
      appCapabilities: { availableDisplayModes: ["inline", "fullscreen"] },
    })
    const { hostContext, ...host } = opened.result ?? {}
    document.documentElement.style.colorScheme = hostContext?.theme ?? "light dark"
    Object.assign(visit, { host, hostContext: withoutLook(hostContext), hostError: opened.error, connected: since() })
    post({ method: "ui/notifications/initialized", params: {} })
    large = hostContext?.displayMode === "fullscreen"
    visit.webAssembly = await allowed(() =>
      WebAssembly.instantiate(new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00])),
    )
    if (!large) await measureHeights()
    if (large) offerMessage()
    else offerLarger()
    fit()
    void note()
    await measureSizes()
    await measureHolds()
    void note({ finished: since() })
    showResults()
  }
  void measure()
}
