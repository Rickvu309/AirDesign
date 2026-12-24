import type { AdminFeedback, AdminFeedbackItem } from "@airdesign/catalog"

function place(
  items: readonly AdminFeedbackItem[],
  item: AdminFeedbackItem,
  when: (each: AdminFeedbackItem) => string,
) {
  return [...items, item].sort((a, b) => when(b).localeCompare(when(a)) || a.id.localeCompare(b.id))
}

export function withHandled(data: AdminFeedback, id: string, handled: AdminFeedbackItem["handled"]): AdminFeedback {
  const item = [...data.open.items, ...data.handled.items].find((each) => each.id === id)
  if (item === undefined) return data
  const moved = (item.handled === null) === (handled === null) ? 0 : handled === null ? 1 : -1
  const next = { ...item, handled }
  const open = data.open.items.filter((each) => each.id !== id)
  const done = data.handled.items.filter((each) => each.id !== id)
  return {
    ...data,
    open: {
      total: data.open.total + moved,
      items: handled === null ? place(open, next, (each) => each.at) : open,
    },
    handled: {
      total: data.handled.total - moved,
      items: handled === null ? done : place(done, next, (each) => each.handled?.at ?? ""),
    },
  }
}
