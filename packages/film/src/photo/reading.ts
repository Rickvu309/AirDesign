const readers = 3
const worthWaiting = 60

type Closing = { readonly close: () => void }
type Reader<Sample> = { readonly coming: AsyncGenerator<Sample, void, unknown>; sample: Sample; frame: number }

export function readingOf<Sample extends Closing>(
  from: (frame: number) => AsyncGenerator<Sample, void, unknown>,
  frameOf: (sample: Sample) => number,
) {
  const held: Reader<Sample>[] = []

  function drop(reader: Reader<Sample>) {
    held.splice(held.indexOf(reader), 1)
    reader.sample.close()
    void reader.coming.return().catch(() => undefined)
  }

  async function step(reader: Reader<Sample>): Promise<boolean> {
    const { done, value } = await reader.coming.next()
    if (done === true) return false
    reader.sample.close()
    reader.sample = value
    reader.frame = frameOf(value)
    return true
  }

  async function readerFor(frame: number): Promise<Reader<Sample>> {
    const [near] = held
      .filter((each) => each.frame <= frame && frame - each.frame <= worthWaiting)
      .sort((one, other) => other.frame - one.frame)
    if (near !== undefined) return near
    const coming = from(frame)
    const { done, value } = await coming.next()
    if (done === true) throw new Error("this video has no such frame")
    if (held.length >= readers) drop(held[0]!)
    const reader = { coming, sample: value, frame: frameOf(value) }
    held.push(reader)
    return reader
  }

  return {
    async read(frame: number): Promise<Sample> {
      const reader = await readerFor(frame)
      held.splice(held.indexOf(reader), 1)
      held.push(reader)
      try {
        while (reader.frame < frame && (await step(reader)));
      } catch (error) {
        drop(reader)
        throw error
      }
      return reader.sample
    },
    rest() {
      for (const reader of [...held]) drop(reader)
    },
  }
}
