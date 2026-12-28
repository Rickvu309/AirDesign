import { useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { filmCopy } from "@/copy/film-copy"
import type { AnyFilm } from "@/film-read/read-film"
import type { FilmPlayer } from "@/film-watch/use-film-player"
import { composing } from "@/lib/composing"
import { useWatchedValue } from "@/lib/watched"
import { levelOf, loudnessOf } from "./loudness"
import { musicLevel, usualLevel } from "./music"
import type { Music } from "./own-song"

const words = filmCopy.sound
const loudness = loudnessOf()
const row = "flex h-8 px-1.5 items-center gap-3 text-[length:var(--type-dense)]"
const said = "w-14 shrink-0 text-muted-foreground"

function Volume({ percent }: { readonly percent: number }) {
  return (
    <label className={row}>
      <span className={said}>{words.volume}</span>
      <Slider
        min={0}
        max={100}
        step={5}
        value={percent}
        words={`${String(percent)}%`}
        onChange={(next) => loudness.turnTo(next / 100)}
        className="flex-1"
      />
    </label>
  )
}

function OwnSong({ music, onPick }: { readonly music: Music; readonly onPick: () => void }) {
  const { song, adding, stop, takeOut } = music
  const name = adding === null ? song : words.adding(adding)
  return (
    <div className={row}>
      <span className={said} />
      {name === null ? null : (
        <span className="min-w-0 flex-1 truncate" title={name}>
          {name}
        </span>
      )}
      <Button
        type="button"
        variant="muted"
        size="panel-caption"
        className={name === null ? "-ml-1.5" : "-mr-1.5"}
        onClick={name === null ? onPick : adding === null ? takeOut : stop}
      >
        {name === null ? words.own : adding === null ? words.takeOut : words.stop}
      </Button>
    </div>
  )
}

export function SoundControl({
  film,
  player,
  music: own,
}: {
  readonly film: AnyFilm
  readonly player: FilmPlayer
  readonly music: Music | null
}) {
  const heard = useWatchedValue(loudness)
  const [open, setOpen] = useState<"rested" | "held" | null>(null)
  const finger = useRef(false)
  const rested = useRef(false)
  const panel = useRef<HTMLDivElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const { player: opened } = player
  const level = levelOf(heard)
  useEffect(() => opened?.loud(level), [opened, level])
  const music = musicLevel(film)
  const [kept, keep] = useState(usualLevel)
  if (music > 0 && music !== kept) keep(music)
  useEffect(() => {
    if (open !== null) rested.current = open === "rested"
    if (open !== "rested") return
    const typed = (event: KeyboardEvent) => {
      const { key, target } = event
      if (composing(event) || key === "Escape" || (target instanceof Node && panel.current?.contains(target))) return
      flushSync(() => setOpen(null))
    }
    window.addEventListener("keydown", typed, true)
    return () => window.removeEventListener("keydown", typed, true)
  }, [open])
  return (
    <>
      {own === null ? null : (
        <input
          ref={picker}
          type="file"
          accept="audio/mpeg,audio/mp4,audio/wav,.mp3,.m4a,.wav"
          hidden
          aria-label={words.ownFile}
          onChange={({ currentTarget }) => {
            const [file] = currentTarget.files ?? []
            currentTarget.value = ""
            if (file !== undefined) own.take(file)
          }}
        />
      )}
      <Popover
        open={open !== null}
        onOpenChange={(next, details) => {
          const { reason, event } = details
          if (reason === "trigger-press" && !(finger.current && "detail" in event && event.detail !== 0)) {
            details.cancel()
            loudness.press()
          } else setOpen(next ? (reason === "trigger-hover" ? "rested" : "held") : null)
        }}
      >
        <PopoverTrigger
          openOnHover
          delay={150}
          closeDelay={200}
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={level === 0 ? words.unmute : words.mute}
              onPointerDown={({ pointerType }) => {
                finger.current = pointerType === "touch"
              }}
              onMouseDown={(event) => event.preventDefault()}
              onKeyDown={(event) => {
                if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return
                event.preventDefault()
                event.stopPropagation()
                setOpen("held")
              }}
            />
          }
        >
          <EditorIcon name={level === 0 ? "soundOff" : "sound"} />
        </PopoverTrigger>
        <PopoverContent
          ref={panel}
          finalFocus={() => !rested.current}
          side="top"
          align="start"
          sideOffset={8}
          aria-label={words.name}
          className="w-60 gap-1"
        >
          <Volume percent={heard.muted ? 0 : Math.round(heard.volume * 100)} />
          {own === null ? null : (
            <>
              <label className={row}>
                <span className={said}>{words.music}</span>
                <Switch checked={music > 0} onCheckedChange={(on) => own.turn(on ? kept : 0)} />
              </label>
              <OwnSong music={own} onPick={() => picker.current?.click()} />
            </>
          )}
        </PopoverContent>
      </Popover>
    </>
  )
}
