import type { Family } from "@/daydream/families"
import { Bars } from "@/daydream/figures/bars"
import { Clock } from "@/daydream/figures/clock"
import { Coffee } from "@/daydream/figures/coffee"
import { Curve } from "@/daydream/figures/curve"
import { Donut } from "@/daydream/figures/donut"
import { Dual } from "@/daydream/figures/dual"
import { everyLay, type Figure } from "@/daydream/figures/figure"
import { Hundred } from "@/daydream/figures/hundred"
import { WorldMap } from "@/daydream/figures/map"
import { Moon } from "@/daydream/figures/moon"
import { Radial } from "@/daydream/figures/radial"
import { Seats } from "@/daydream/figures/seats"
import { Sprout } from "@/daydream/figures/sprout"
import { BoardTable } from "@/daydream/figures/table"
import { Tiers } from "@/daydream/figures/tiers"
import { Timeline } from "@/daydream/figures/timeline"
import { NumberSlide } from "@/daydream/full/number-slide"
import { QuestionSlide } from "@/daydream/full/question-slide"
import { ThanksSlide } from "@/daydream/full/thanks-slide"
import { TypeSlide } from "@/daydream/full/type-slide"
import { Org } from "@/daydream/figures/org"
import { Gantt } from "@/daydream/figures/gantt"
import { Heat } from "@/daydream/figures/heat"
import { Matrix } from "@/daydream/figures/matrix"
import { Iceberg } from "@/daydream/figures/iceberg"
import { Layers } from "@/daydream/figures/layers"
import { Funnel } from "@/daydream/figures/funnel"
import { Network } from "@/daydream/figures/network"
import { Podium } from "@/daydream/figures/podium"
import { List } from "@/daydream/figures/list"
import { Kpis } from "@/daydream/figures/kpis"
import { Pizza } from "@/daydream/figures/pizza"
import { Heart } from "@/daydream/figures/heart"

export const figures: { readonly [Each in Family]: Figure<Each> } = {
  type: { kind: "full", draw: TypeSlide },
  number: { kind: "full", draw: NumberSlide },
  bars: { kind: "beside", lays: everyLay, draw: Bars },
  dual: { kind: "beside", lays: [0, 3], draw: Dual },
  seats: { kind: "beside", lays: everyLay, draw: Seats },
  donut: { kind: "beside", lays: [0, 1, 2], draw: Donut },
  tiers: { kind: "beside", lays: everyLay, draw: Tiers },
  timeline: { kind: "beside", lays: [0, 3], draw: Timeline },
  question: { kind: "full", draw: QuestionSlide },
  thanks: { kind: "full", draw: ThanksSlide },
  curve: { kind: "beside", lays: everyLay, draw: Curve },
  map: { kind: "beside", lays: [0, 3], draw: WorldMap },
  hundred: { kind: "beside", lays: everyLay, draw: Hundred },
  org: { kind: "beside", lays: everyLay, draw: Org },
  radial: { kind: "beside", lays: [1, 2], draw: Radial },
  heat: { kind: "beside", lays: [0, 3], draw: Heat },
  gantt: { kind: "beside", lays: everyLay, draw: Gantt },
  matrix: { kind: "beside", lays: everyLay, draw: Matrix },
  iceberg: { kind: "beside", lays: [0, 2, 3], draw: Iceberg },
  layers: { kind: "beside", lays: everyLay, draw: Layers },
  sprout: { kind: "beside", lays: [0, 3], draw: Sprout },
  funnel: { kind: "beside", lays: everyLay, draw: Funnel },
  clock: { kind: "beside", lays: [1, 2], draw: Clock },
  network: { kind: "beside", lays: everyLay, draw: Network },
  podium: { kind: "beside", lays: everyLay, draw: Podium },
  list: { kind: "beside", lays: everyLay, draw: List },
  table: { kind: "beside", lays: everyLay, draw: BoardTable },
  kpis: { kind: "beside", lays: everyLay, draw: Kpis },
  pizza: { kind: "beside", lays: everyLay, draw: Pizza },
  coffee: { kind: "beside", lays: [0, 3], draw: Coffee },
  moon: { kind: "beside", lays: [0, 3], draw: Moon },
  heart: { kind: "beside", lays: everyLay, draw: Heart },
}

export const laysOf = (family: Family): readonly number[] => {
  const figure = figures[family]
  return figure.kind === "beside" ? figure.lays : family === "type" ? [0, 1, 2, 3, 4, 5, 6, 7] : [0, 1, 2]
}
