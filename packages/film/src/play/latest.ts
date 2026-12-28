export function latest<Answer>(ask: () => Promise<Answer>): () => Promise<Answer> {
  let now: Promise<Answer> | null = null
  let next: Promise<Answer> | null = null

  async function begin(): Promise<Answer> {
    next = null
    const mine = ask()
    now = mine
    try {
      return await mine
    } finally {
      if (now === mine) now = null
    }
  }

  return async () => {
    if (next !== null) return next
    if (now === null) return begin()
    next = now.then(begin, begin)
    return next
  }
}
