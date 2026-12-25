import { holdsStill, partsOf, pauseSwitch, whileNear } from "../motion/page-motion"
import { moveAira } from "./hero-aira"
import { sceneMakers, type Stage } from "./hero-scenes"
import { heroScenes } from "./hero-scenes-art"
import { airaMood, askFor, askOf, askReady, askShown, nextTurn, settledOn, showStart } from "./hero-turns"

const narrowScreen = "(max-width: 900px) and (orientation: portrait)"
const overlapSeconds = 1.1
const toneChangeSeconds = 0.35
const lastScene = heroScenes.length - 1

export function playHeroShow(hero: HTMLElement): void {
  const part = partsOf(hero)
  const box = part("[data-box]")
  const dock = part("[data-dock]")
  const typed = part("[data-typed]")
  const caret = part("[data-caret]")
  const pose = moveAira(part<SVGElement>("[data-hero-aira]"))
  const chips = [...hero.querySelectorAll<HTMLButtonElement>("[data-chip]")]
  const topEdges = document.querySelectorAll<HTMLMetaElement>("meta[name=theme-color]")
  const scenes = heroScenes.map((facts) => {
    const root = part(`[data-scene="${facts.name}"]`)
    return { ...facts, root, ...sceneMakers[facts.name](root) }
  })
  const still = holdsStill()
  let turn = still ? settledOn(lastScene) : showStart
  let marked: number | undefined

  const mark = () => {
    if (marked === turn.scene) return
    marked = turn.scene
    chips.forEach((chip, index) => chip.setAttribute("aria-pressed", String(index === marked)))
    topEdges.forEach((meta) => (meta.content = heroScenes[turn.scene]?.top ?? meta.content))
  }

  const draw = () => {
    mark()
    scenes.forEach(({ root, draw: drawScene }, index) => {
      const current = index === turn.scene
      const leaving = index === turn.before && turn.seconds < overlapSeconds
      root.style.visibility = current || leaving ? "visible" : "hidden"
      root.style.zIndex = current ? "2" : "1"
      if (current) drawScene(turn.seconds)
    })
    if (turn.seconds > toneChangeSeconds) dock.toggleAttribute("data-on-dark", scenes[turn.scene]?.onDark === true)
    const words = still ? askOf(turn.scene) : askShown(turn)
    if (typed.textContent !== words) typed.textContent = words
    caret.hidden = still || words === ""
    box.toggleAttribute("data-ready", askReady(turn))
  }

  const fit = () => {
    const stage: Stage = {
      width: hero.clientWidth,
      height: hero.clientHeight,
      narrow: matchMedia(narrowScreen).matches,
      clear: hero.clientHeight - dock.offsetHeight,
    }
    scenes.forEach((scene) => scene.fit(stage))
    draw()
  }

  const paused = still ? () => true : pauseSwitch(part<HTMLButtonElement>("[data-demo-pause]"))
  chips.forEach((chip, scene) =>
    chip.addEventListener("click", () => {
      if (scene === turn.scene) return
      turn = paused() ? settledOn(scene) : askFor(turn, scene)
      draw()
    }),
  )
  fit()
  void document.fonts.ready.then(fit)
  new ResizeObserver(fit).observe(hero)
  if (still) return

  whileNear(hero, (seconds) => {
    if (paused()) return
    turn = nextTurn(turn, seconds)
    draw()
    pose(seconds, airaMood(turn))
  })
}
