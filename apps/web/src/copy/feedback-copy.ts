function retryWhen(retryAt: Date): string {
  const today = new Date()
  const tomorrow = new Date(today)
  tomorrow.setDate(today.getDate() + 1)
  const day = retryAt.toDateString()
  const time = new Intl.DateTimeFormat(undefined, { timeStyle: "short" }).format(retryAt)
  if (day === today.toDateString()) return `at ${time} today`
  if (day === tomorrow.toDateString()) return `at ${time} tomorrow`
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(retryAt)
  return `on ${date}`
}

export const feedbackCopy = {
  title: "Send feedback",
  label: "What broke or felt off?",
  reply: "We may reply to your email address.",
  send: "Send",
  sending: "Sending…",
  sent: "Thanks for your feedback.",
  failed: "Unable to send. Try again.",
  limit: (retryAt: Date) => `You’ve reached the daily feedback limit. You can send another ${retryWhen(retryAt)}.`,
} as const
