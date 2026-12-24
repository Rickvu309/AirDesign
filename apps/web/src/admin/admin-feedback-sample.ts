import type { AdminFeedback, AdminFeedbackItem } from "@airdesign/catalog"

function feedbackItem(
  id: number,
  email: string,
  name: string,
  fields: Partial<AdminFeedbackItem> & Pick<AdminFeedbackItem, "at" | "words">,
): AdminFeedbackItem {
  return {
    id: `3f1c2a8e-5b8c-4b51-a4e1-${String(id).padStart(12, "0")}`,
    email,
    name,
    from: "person",
    page: "editor",
    version: "3e75676",
    issue: null,
    handled: null,
    ...fields,
  }
}

export const sampleFeedback: AdminFeedback = {
  hidden: 4,
  open: {
    total: 3,
    items: [
      feedbackItem(1, "ana@example.com", "Ana Ruiz", {
        at: "2026-12-22T07:12:00Z",
        words:
          "The bar chart keeps its old colors after I change the style. I expected it to follow, like the text does.",
        issue: "ad-12",
      }),
      feedbackItem(2, "ben@example.com", "Ben Ito", {
        at: "2026-12-12T02:30:00Z",
        words: "insert() refused a table with 14 rows, and the note did not say what the limit is.",
        from: "agent",
        page: null,
      }),
      feedbackItem(3, "noname@example.com", "", {
        at: "2026-12-10T02:30:00Z",
        words:
          "Mình thích ứng dụng này!\n\nBa điều nhỏ:\n  1. Phông chữ tiếng Việt bị đổi khi xuất PDF\n  2. 表の列幅がずれます\n  3. النص العربي يظهر من اليسار",
        page: "home",
      }),
    ],
  },
  handled: {
    total: 1,
    items: [
      feedbackItem(4, "mia@example.com", "Mia Chen", {
        at: "2026-12-08T09:00:00Z",
        words: "Can I set a default font for new decks?",
        page: "home",
        issue: "ad-9",
        handled: { at: "2026-12-09T03:15:00Z", by: "kai@example.com" },
      }),
    ],
  },
}

const longWords = Array.from(
  { length: 14 },
  (_, at) =>
    `${at + 1}. The deck I am building has many slides, and each one repeats the same small problem with its title.`,
).join("\n")

export const sampleFeedbackHard: AdminFeedback = {
  hidden: 4,
  open: {
    total: 240,
    items: [
      feedbackItem(5, `${"a".repeat(60)}@example.com`, "Maximiliana Konstantinopolitanskaya-Featherstonehaugh", {
        at: "2026-12-22T07:12:00Z",
        words: longWords,
      }),
      feedbackItem(6, "sam@example.com", "Sam Okafor", {
        at: "2026-12-21T07:12:00Z",
        words: `https://example.com/${"path".repeat(80)}`,
        from: "agent",
        page: null,
        issue: "ad-14",
      }),
      feedbackItem(7, "leo@example.com", "Leo Park", {
        at: "2026-12-20T07:12:00Z",
        words: "النص العربي يظهر من اليسار في كل شريحة، وأتوقع أن يبدأ من اليمين.",
      }),
      feedbackItem(8, "mia@example.com", "Mia Chen", {
        at: "2026-12-19T07:12:00Z",
        words: "図表の色が変わりません。".repeat(24),
      }),
    ],
  },
  handled: {
    total: 1,
    items: [
      feedbackItem(9, "ana@example.com", "Ana Ruiz", {
        at: "2026-12-08T09:00:00Z",
        words: longWords,
        handled: { at: "2026-12-09T03:15:00Z", by: "kai@example.com" },
      }),
    ],
  },
}
