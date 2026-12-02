import { airaFontRequest } from "@/copy/aira-copy"
import { catalog, projectTools } from "@airdesign/catalog"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { readSavedChat, restoredChat, savedChat } from "@/aira/aira-history"
import { airaChat, airaStep, type AiraEnd, type AiraExchange, type AiraStep, type ToolState } from "@/aira/aira-loop"
import { airaActivityAfter, type Activity } from "@/aira/aira-activity"
import { ExchangeView } from "@/aira/aira-reply"
import { stepLine } from "@/aira/aira-steps"
import { airaCopy } from "@/copy/aira-copy"
import { productCopy } from "@/copy/product-copy"

const states: readonly ToolState[] = ["working", "done", "refused", "stopped"]
const markOf: Readonly<Record<ToolState, string>> = {
  working: "progress",
  done: "check",
  refused: "x",
  stopped: "x",
}

function exchange(steps: readonly AiraStep[], end: AiraEnd = "done", runs: readonly string[] = []): AiraExchange {
  return { asked: "Make the title shorter", steps, end, runs }
}

function view(of: AiraExchange, onRetry?: () => void, phase?: Activity) {
  const running = of.steps.find((step) => step.kind === "tool" && step.state === "working")
  return renderToStaticMarkup(
    <ExchangeView
      exchange={of}
      resets={undefined}
      onUndo={undefined}
      onRetry={onRetry}
      phase={phase}
      activeTool={running?.kind === "tool" ? running.id : undefined}
    />,
  )
}

function plain(markup: string): string {
  return markup.replaceAll("&#x27;", "'")
}

function marks(markup: string): string[] {
  return [...markup.matchAll(/data-step-mark="([a-z]+)"/gu)].map((found) => found[1] ?? "")
}

describe("a step Aira takes", () => {
  it("shows a progress mark while it runs, a check when it is done, and a cross when it was refused or stopped, for every step word", () => {
    for (const { name } of projectTools(catalog)) {
      for (const state of states) {
        const words = stepLine(name, state)
        if (words === null) continue
        const markup = view(
          exchange([{ kind: "tool", id: "t1", name, state }], state === "working" ? "working" : "done"),
        )
        expect(plain(markup), `${name} ${state}`).toContain(words)
        expect(marks(markup), `${name} ${state}`).toEqual([markOf[state]])
      }
    }
  })

  it("moves only the step that is executing while later steps wait", () => {
    const first = { kind: "tool", id: "first", name: "airdesign_execute", state: "working" } satisfies AiraStep
    const second = { ...first, id: "second" }
    const markup = renderToStaticMarkup(
      <ExchangeView
        exchange={exchange([first, second], "working")}
        resets={undefined}
        onUndo={undefined}
        onRetry={undefined}
        activeTool={first.id}
      />,
    )
    expect(marks(markup)).toEqual(["progress", "queued"])
  })

  it("marks the summary of several finished steps and each step it opens to", () => {
    const steps: AiraStep[] = [
      { kind: "tool", id: "t1", name: "airdesign_execute", state: "done" },
      { kind: "tool", id: "t2", name: "airdesign_execute", state: "done" },
    ]
    expect(marks(view(exchange(steps)))).toEqual(["check"])
  })

  it("moves nothing for a person who asked for reduced motion", () => {
    const markup = view(exchange([{ kind: "tool", id: "t1", name: "airdesign_execute", state: "working" }], "working"))
    expect(markup).toMatch(/data-step-mark="progress"[^>]*>[^<]*<span class="[^"]*motion-safe:animate-spin/u)
    expect(markup).not.toMatch(/(?<!motion-safe:)animate-spin/u)
  })
})

describe("Aira's reply activity", () => {
  const tool = { kind: "tool", id: "t1", name: "airdesign_execute", state: "working" } satisfies AiraStep
  const text = { kind: "text", text: "I will check the result." } satisfies AiraStep

  it("starts inside an Aira message before the first reply", () => {
    expect(view(exchange([], "working"))).toMatch(/data-role="assistant"[^>]*>.*data-aira-activity="waiting"/u)
    expect(view(exchange([], "working"))).not.toContain(`>${productCopy.agentName}</span>`)
  })

  it("keeps tool activity through trailing text and waits for the next reply after the result", () => {
    const delta = { type: "text", text: text.text } as const
    const writing = airaActivityAfter({ phase: "waiting" }, delta)
    expect(view(exchange([text], "working"), undefined, writing?.phase)).toContain(airaCopy.writing)
    const announced = { type: "tool", id: tool.id, name: tool.name } as const
    expect(airaActivityAfter(writing, announced)).toBe(writing)
    const running = airaActivityAfter(writing, { ...announced, type: "running" })
    expect(airaActivityAfter(running, delta)).toEqual({ phase: "tool", tool: tool.id })
    expect(view(exchange([tool, text], "working"), undefined, running?.phase)).toContain(airaCopy.runningStep)
    const finished = { ...tool, state: "done" } satisfies AiraStep
    const next = airaActivityAfter(running, {
      type: "answered",
      answer: { type: "tool_result", tool_use_id: tool.id, content: "OK" },
      state: "done",
      run: undefined,
    })
    expect(view(exchange([finished, text], "working"), undefined, next?.phase)).toContain(airaCopy.waitingForNext)
    expect(airaActivityAfter(next, delta)).toEqual({ phase: "writing" })
  })

  it("starts a retry from waiting and gives an interrupted reply an ending", () => {
    expect(airaActivityAfter({ phase: "writing" }, { type: "retry" })).toEqual({ phase: "waiting" })
    expect(view(exchange([], "stopped"))).toContain(airaCopy.requestStopped)
    expect(view(exchange([text]))).not.toContain(airaCopy.writing)
  })
})

describe("a step that is running", () => {
  it("shows the spinner as its one working signal and leaves its words still", () => {
    const steps: AiraStep[] = [
      { kind: "tool", id: "t1", name: "airdesign_execute", state: "done" },
      { kind: "tool", id: "t2", name: "airdesign_execute", state: "working" },
    ]
    const markup = view(exchange(steps, "working"))
    expect(marks(markup)).toContain("progress")
    expect(markup).not.toContain("shimmer")
  })
})

describe("a request that could not finish", () => {
  it("offers Try again when it failed and a retry can work", () => {
    expect(view(exchange([], "failed"), () => undefined)).toContain(airaCopy.retry)
  })

  it("offers no Try again when nothing can be retried", () => {
    expect(view(exchange([], "failed"))).not.toContain(airaCopy.retry)
    for (const end of ["out-of-usage", "signed-out", "country", "off", "malformed"] as const) {
      expect(
        view(exchange([], end), () => undefined),
        end,
      ).not.toContain(airaCopy.retry)
    }
  })

  it("says what is true when Aira is switched off or the chat cannot be sent, and offers Undo only when runs landed", () => {
    const off = plain(view(exchange([], "off"), () => undefined))
    expect(off).toContain(airaCopy.offTitle)
    expect(off).toContain(airaCopy.offBody)
    expect(off).not.toContain(airaCopy.failedTitle)
    const malformed = plain(view(exchange([], "malformed"), () => undefined))
    expect(malformed).toContain(airaCopy.malformedTitle)
    expect(malformed).toContain(airaCopy.malformedBody)
    expect(malformed).not.toContain(productCopy.undo)
    const landed = plain(
      renderToStaticMarkup(
        <ExchangeView
          exchange={exchange([], "off", ["r1"])}
          resets={undefined}
          onUndo={() => undefined}
          onRetry={undefined}
        />,
      ),
    )
    expect(landed).toContain(airaCopy.keptNote)
    expect(landed).toContain(productCopy.undo)
  })

  it("says plainly that Aira is not offered in the person's country or region", () => {
    const markup = view(exchange([], "country"), () => undefined)
    expect(plain(markup)).toContain(airaCopy.notOffered)
    expect(markup).not.toContain(airaCopy.failedTitle)
  })

  it("names what failed and the next step", () => {
    expect(airaCopy.failedNothing).toMatch(/try again/iu)
    expect(airaCopy.failedKept).toMatch(/try again/iu)
  })
})

describe("a request Aira's changes were undone from", () => {
  function offered(of: AiraExchange) {
    return plain(
      renderToStaticMarkup(
        <ExchangeView exchange={of} resets={undefined} onUndo={() => undefined} onRetry={undefined} />,
      ),
    )
  }

  const edited: AiraStep[] = [{ kind: "tool", id: "t1", name: "airdesign_execute", state: "done" }]

  it("says the changes are undone and offers Undo no more", () => {
    const markup = offered(exchange(edited, "undone", ["r1"]))
    expect(markup).toContain(airaCopy.undone)
    expect(markup).not.toContain(`>${productCopy.undo}<`)
  })

  it("names the layers the undo kept because they were changed after Aira made them", () => {
    const one = offered({ ...exchange(edited, "undone", ["r1"]), kept: ["“Revenue”"] })
    expect(one).toContain(`${airaCopy.undone} “Revenue” stays because it was changed after Aira made it.`)
    const two = offered({ ...exchange(edited, "undone", ["r1"]), kept: ["a group", "“Revenue”"] })
    expect(two).toContain("A group and “Revenue” stay because they were changed after Aira made them.")
  })

  it("names what stays and offers Undo again when the undo landed nothing, as the Agents panel does", () => {
    const markup = offered({ ...exchange(edited, "done", ["r1"]), left: ["“Card”"], waiting: ["“Logo”"] })
    expect(markup).toContain(
      "“Card” stays where it is, because the place it came from has changed. “Logo” can't come back until the frame it was in is back.",
    )
    expect(markup).not.toContain(airaCopy.undone)
    expect(markup).not.toContain(airaCopy.undoRefused)
    expect(markup).toContain(productCopy.undo)
  })

  it("says the undo was refused and still offers Undo, which works again once the newer change is undone", () => {
    const markup = offered({ ...exchange(edited, "done", ["r1"]), undoRefused: true })
    expect(markup).toContain(airaCopy.undoRefused)
    expect(markup).toContain(productCopy.undo)
  })

  it("says an undo failed and offers Undo again", () => {
    const markup = offered({ ...exchange(edited, "done", ["r1"]), undoFailed: true })
    expect(markup).toContain(airaCopy.undoFailed)
    expect(markup).toContain(productCopy.undo)
    expect(markup).not.toMatch(/<button[^>]*\sdisabled=""/u)
  })
})

it("names the missing glyphs and layers and offers a font fix instead of a plain retry", () => {
  const refused = exchange([
    {
      kind: "tool",
      id: "t1",
      name: "airdesign_execute",
      state: "refused",
      refusal: "fonts",
      fontIssue: { kind: "coverage", characters: "収益", layers: ["t:2", "t:3"], layerNames: [] },
    },
  ])
  const markup = view(refused, () => undefined)
  expect(markup).not.toContain("t:2")
  expect(markup).not.toContain("t:3")
  expect(markup).toContain("2 text layers")
  expect(markup).toContain(airaCopy.fixFonts)
  expect(markup).not.toContain(airaCopy.retry)
})

it("clears the font refusal after the same bake succeeds in the turn", () => {
  const markup = view(
    exchange([
      {
        kind: "tool",
        id: "t1",
        name: "airdesign_execute",
        state: "refused",
        refusal: "fonts",
        fontIssue: { kind: "coverage", characters: "収益", layers: ["t:2"], layerNames: [], target: "t:1" },
      },
      { kind: "tool", id: "t2", name: "airdesign_execute", state: "done", bakedLayouts: ["t:1"] },
    ]),
    () => undefined,
  )
  expect(markup).not.toContain(airaCopy.fixFonts)
  expect(markup).not.toContain("Auto layout is still on")
})

it("shows only the latest reason for a frame Aira tried twice", () => {
  const issue = { characters: "", layers: ["t:2"], layerNames: ["Revenue"], target: "t:1" }
  const markup = view(
    exchange([
      {
        kind: "tool",
        id: "t1",
        name: "airdesign_execute",
        state: "refused",
        refusal: "fonts",
        fontIssue: { ...issue, kind: "coverage" },
      },
      {
        kind: "tool",
        id: "t2",
        name: "airdesign_execute",
        state: "refused",
        refusal: "fonts",
        fontIssue: { ...issue, kind: "pending" },
      },
    ]),
    () => undefined,
  )
  expect(markup).toContain("A font hasn’t loaded")
  expect(markup).toContain("Try again when the text updates.")
  expect(markup).not.toContain("Aira can switch fonts")
  expect(markup).not.toContain("Couldn't change slides")
})

it("asks Aira to retry every change in the refused batch with the fonts fixed", () => {
  const request = airaFontRequest(["t:2"], "t:1")
  expect(request).toContain("Run the refused airdesign_execute script again")
  expect(request).toContain("Keep every other operation in the script")
  expect(request).toContain("None of that script landed")
})

it("names the text Aira cannot shape and offers the Design panel", () => {
  const markup = view(
    exchange([
      {
        kind: "tool",
        id: "t1",
        name: "airdesign_execute",
        state: "refused",
        refusal: "fonts",
        fontIssue: {
          kind: "shaping",
          characters: "",
          layers: ["t:2"],
          layerNames: ["Greeting"],
          shaping: ["Arabic text"],
        },
      },
    ]),
    () => undefined,
  )
  expect(markup).toContain("Arabic text in “Greeting”")
  expect(markup).toContain("None of the changes in this edit were applied.")
  expect(markup).toContain("You can remove auto layout in the Design panel.")
  expect(markup).not.toContain(airaCopy.retry)
})

describe("a reply Aira writes in Markdown", () => {
  const element = (tag: string, text: string) => new RegExp(`<${tag}(?:\\s[^>]*)?>${text}</${tag}>`, "u")
  const said = (text: string) => view(exchange([{ kind: "text", text }]))

  it("shows emphasis, headings, lists, quotes and code as formatting instead of marks", () => {
    const markup = said(
      [
        "## What changed",
        "",
        "The title is **shorter** and the subtitle is *quieter*.",
        "",
        "- Slide one",
        "- Slide two",
        "",
        "1. Open the deck",
        "2. Present it",
        "",
        "> Keep each title to one line.",
        "",
        "Set `fontSize` to 40.",
        "",
        "```",
        "title.fontSize = 40",
        "```",
      ].join("\n"),
    )
    expect(markup).toMatch(element("h2", "What changed"))
    expect(markup).toMatch(element("strong", "shorter"))
    expect(markup).toMatch(element("em", "quieter"))
    expect(markup).toMatch(/<ul[^>]*>\s*<li[^>]*>Slide one<\/li>\s*<li[^>]*>Slide two<\/li>\s*<\/ul>/u)
    expect(markup).toMatch(/<ol[^>]*>\s*<li[^>]*>Open the deck<\/li>\s*<li[^>]*>Present it<\/li>\s*<\/ol>/u)
    expect(markup).toMatch(/<blockquote[^>]*>\s*<p[^>]*>Keep each title to one line\.<\/p>\s*<\/blockquote>/u)
    expect(markup).toMatch(element("code", "fontSize"))
    expect(markup).toMatch(/<pre[^>]*><code[^>]*>title\.fontSize = 40\n?<\/code><\/pre>/u)
    expect(markup).not.toMatch(/\*\*|## |```/u)
  })

  it("shows tables, struck words and checklists", () => {
    const markup = said(
      [
        "| Slide | Change |",
        "| --- | --- |",
        "| 1 | Title |",
        "",
        "~~Draft~~ Final",
        "",
        "- [x] Title",
        "- [ ] Chart",
      ].join("\n"),
    )
    expect(markup).toMatch(/<table[^>]*>/u)
    expect(markup).toMatch(element("th", "Slide"))
    expect(markup).toMatch(element("td", "Title"))
    expect(markup).toMatch(element("del", "Draft"))
    const boxes = markup.match(/<input[^>]*type="checkbox"[^>]*>/gu) ?? []
    expect(boxes).toHaveLength(2)
    expect(boxes.filter((box) => box.includes('checked=""'))).toHaveLength(1)
    expect(boxes.every((box) => box.includes('disabled=""'))).toBe(true)
  })

  it("opens a link in a new tab, written or bare", () => {
    const markup = said("Read [the guide](https://airdesign.app/guide) or https://airdesign.app/help.")
    expect(markup).toMatch(
      /<a(?=[^>]*href="https:\/\/airdesign\.app\/guide")(?=[^>]*target="_blank")(?=[^>]*rel="noopener noreferrer")[^>]*>the guide<\/a>/u,
    )
    expect(markup).toMatch(
      /<a(?=[^>]*href="https:\/\/airdesign\.app\/help")(?=[^>]*target="_blank")[^>]*>https:\/\/airdesign\.app\/help<\/a>/u,
    )
  })

  it("keeps a footnote link on the reply instead of opening a new tab", () => {
    const links = said("Revenue grew[^1].\n\n[^1]: Q3 report").match(/<a\b[^>]*href="#[^"]*"[^>]*>/gu) ?? []
    expect(links).toHaveLength(2)
    expect(links.filter((link) => link.includes("target="))).toEqual([])
  })

  it("links each footnote and its description to the reply that owns it", () => {
    const markup = view(
      exchange([
        { kind: "text", text: "Revenue grew[^1].\n\n[^1]: Q3 report" },
        { kind: "added", text: "And the quarter before?" },
        { kind: "text", text: "Revenue was steady[^1].\n\n[^1]: Q2 report" },
      ]),
    )
    const replies = markup.split('data-role="assistant"').slice(1)
    expect(replies).toHaveLength(2)
    const ids = [...markup.matchAll(/\sid="([^"]+)"/gu)].map((match) => match[1])
    expect(new Set(ids).size).toBe(ids.length)
    for (const reply of replies) {
      const targets = [...reply.matchAll(/href="#([^"]+)"/gu)].map((match) => match[1])
      const description = reply.match(/aria-describedby="([^"]+)"/u)?.[1]
      expect(targets).toHaveLength(2)
      expect(description).toBeDefined()
      for (const target of [...targets, description]) expect(reply).toContain(`id="${target}"`)
    }
  })

  it("gives repeated references and notes with suffixed labels distinct targets", () => {
    const markup = said("First[^source], second[^source], third[^source-2].\n\n[^source]: A\n[^source-2]: B")
    const ids = [...markup.matchAll(/<a\b[^>]*\sid="([^"]+)"/gu)].map((match) => match[1])
    const backLinks = [...markup.matchAll(/<a\b(?=[^>]*data-footnote-backref)[^>]*href="#([^"]+)"/gu)].map(
      (match) => match[1],
    )
    expect(ids).toHaveLength(3)
    expect(new Set(ids).size).toBe(3)
    expect(backLinks).toEqual(ids)
  })

  it("keeps a line Aira breaks on its own line", () => {
    expect(said("Title: Q3 results\nSubtitle: Revenue grew")).toMatch(
      /Title: Q3 results<br\/>\s*Subtitle: Revenue grew/u,
    )
  })

  it("runs no HTML, fetches no image and follows no script link from a reply", () => {
    const markup = said(
      [
        "<script>alert(1)</script>",
        "",
        '<img src="https://tracker.example/pixel.png" onerror="alert(1)">',
        "",
        "![Revenue chart](https://tracker.example/chart.png)",
        "",
        "[Open](javascript:alert(1))",
      ].join("\n"),
    )
    expect(markup).not.toMatch(/<(?:script|img|iframe)/u)
    expect(markup).not.toMatch(/<[a-z][^>]*\son[a-z]+=/u)
    expect(markup).not.toMatch(/="[^"]*tracker\.example/u)
    expect(markup).not.toMatch(/="javascript:/u)
    expect(markup).not.toMatch(/<a\b[^>]*>Open<\/a>/u)
    expect(markup).toContain("Open")
    expect(markup).toContain("Revenue chart")
  })

  it("formats a reply as it arrives, when it ends, and when the chat is restored", () => {
    let chat = airaStep(airaChat("d1"), { type: "ask", text: "Shorten the title" })
    for (const text of ["The title is **sh", "orter** now.\n\n- Slide", " one"])
      chat = airaStep(chat, { type: "text", text })
    const finished = airaStep(chat, { type: "end", end: "done" })
    const read = readSavedChat(JSON.parse(JSON.stringify(savedChat(chat, { id: "c1", started: 1, updated: 2 }))), "d1")
    const shown = [chat, finished, read && restoredChat(read)].map((each) => each?.exchanges.at(-1))
    expect(shown.map((each) => each?.end)).toEqual(["working", "done", "stopped"])
    for (const each of shown) {
      const markup = each === undefined ? "" : view(each)
      expect(markup).toMatch(element("strong", "shorter"))
      expect(markup).toMatch(element("li", "Slide one"))
    }
  })

  it("leaves the person's own words and step summaries as they were typed", () => {
    const markup = view({
      ...exchange([
        { kind: "tool", id: "t1", name: "airdesign_execute", state: "done", summary: "made **Title** bold" },
        { kind: "added", text: "Also *the* subtitle" },
      ]),
      asked: "Make **Title** bold",
    })
    expect(markup).toContain("Make **Title** bold")
    expect(markup).toContain("Also *the* subtitle")
    expect(markup).toContain("Made **Title** bold")
    expect(markup).not.toMatch(/<(?:strong|em)\b/u)
  })
})
