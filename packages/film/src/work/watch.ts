export function watchOf(time: Pick<Performance, "now"> = performance) {
  let elsewhere = 0
  return {
    at: () => time.now() - elsewhere,
    async away<Made>(work: () => Promise<Made>): Promise<Made> {
      const began = time.now()
      try {
        return await work()
      } finally {
        elsewhere += time.now() - began
      }
    },
  }
}
