import { useLayoutEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { showtimeCopy, showtimeTopics } from "@/copy/showtime-copy"
import { composing } from "@/lib/composing"
import type { Parts } from "./show-state"

const longestTopic = 120
const largest = 7
const smallest = 4.8
const shrinksBy = 165

export function TopicAsk({
  onPart,
  onTyped,
  onAnswer,
}: {
  readonly onPart: (part: Partial<Parts>) => void
  readonly onTyped: (words: string) => void
  readonly onAnswer: (words: string) => void
}) {
  const field = useRef<HTMLTextAreaElement>(null)
  const [words, setWords] = useState("")
  const [sent, setSent] = useState(false)
  useLayoutEffect(() => {
    const area = field.current
    if (area === null) return
    const size = Math.min(largest, Math.max(smallest, shrinksBy / Math.max(1, words.length)))
    area.style.fontSize = `${String(size)}cqw`
    area.style.height = "0"
    area.style.height = `${String(area.scrollHeight + 2)}px`
    if (sent) onAnswer(words.trim().replace(/\s+/g, " "))
  }, [words, sent, onAnswer])
  useLayoutEffect(() => {
    onPart({ field: field.current })
    return () => onPart({ field: null })
  }, [onPart])
  const send = () => {
    if (words.trim() !== "") setSent(true)
  }
  return (
    <>
      <div className="showtime-ask" ref={(ask) => onPart({ ask })}>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            send()
          }}
        >
          <textarea
            ref={field}
            rows={1}
            autoComplete="off"
            autoFocus
            maxLength={longestTopic}
            enterKeyHint="go"
            aria-label={showtimeCopy.topic}
            placeholder={showtimeCopy.topic}
            value={words}
            readOnly={sent}
            onChange={(event) => {
              setWords(event.target.value)
              onTyped(event.target.value)
            }}
            onKeyDown={(event) => {
              if (composing(event) || event.key !== "Enter") return
              event.preventDefault()
              send()
            }}
          />
          <Button type="submit" variant="signature" size="lg">
            {showtimeCopy.help}
          </Button>
        </form>
      </div>
      <div className="showtime-under" ref={(under) => onPart({ under })}>
        <p>{showtimeCopy.noSlides}</p>
        <div>
          {showtimeTopics.map((topic) => (
            <Button
              key={topic}
              variant="stage"
              onClick={() => {
                setWords(topic)
                setSent(true)
              }}
            >
              {topic}
            </Button>
          ))}
        </div>
      </div>
    </>
  )
}
