import { describe, expect, it } from "vitest"
import { chatTitle } from "@/aira/aira-chat-title"

describe("a chat's title", () => {
  it.each([
    ["Fix the typos on every slide", "Fix the typos on every slide"],
    [
      "Make an 8-slide investor update from my notes. Calm, data first.",
      "Make an 8-slide investor update from my notes",
    ],
    [
      "Make the Q3 investor update lead with the number. Keep it calm.",
      "Make the Q3 investor update lead with the number",
    ],
    ["Q3 investor update, please!", "Q3 investor update, please"],
    ["What's 3.5 times 2? Then put it on slide one.", "What's 3.5 times 2"],
    ["  Line one  \nline two", "Line one"],
    ["Shorten   every\ttitle.", "Shorten every title"],
    ["hi! i made lendbook. it remembers who has your drill", "i made lendbook"],
    ["Hey Aira,\n\nMake the title shorter", "Make the title shorter"],
    ["xin chào mọi người 👋 làm video cho app Chợ Sớm", "làm video cho app Chợ Sớm"],
    ["hi!", "hi"],
    ["Hi-fi speakers launch", "Hi-fi speakers launch"],
    ["Hello Kitty calendar", "Hello Kitty calendar"],
    ["Chào mừng năm mới", "Chào mừng năm mới"],
    ["a".repeat(300), "a".repeat(120)],
    [`${"word ".repeat(40)}end`, "word ".repeat(24).trim()],
    ["...", "..."],
  ])("of %j is %j", (ask, title) => {
    expect(chatTitle(ask)).toBe(title)
  })
})
