import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { placementRules, startRules } from "@airdesign/taste"
import { expect, it } from "vitest"

import { charsAhead, laidAhead } from "./lay-ahead.js"

const lines = doom.limits.paragraphs
const texts = Array.from({ length: 300 }, (_, at): doom.TreeNode => {
  const chars = Array.from({ length: lines }, () => "a").join("\n")
  return {
    type: "shape",
    name: `t${String(at)}`,
    props: {
      box: { x: at, y: 10, w: 400, h: 60, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
      text: {
        chars,
        spans: [],
        paras: chars.split("\n").map(() => ({})),
        style: "body",
        resize: "height",
        alignV: "top",
      },
    },
  }
})
const grown = doom.doomFromTree({ theme: testTheme, slides: [{ children: texts }] })
const moved = Array.from({ length: 200 }, (_, at) => grown.ids[`t${String(at)}`]!)

const author: doom.Author = { kind: "person", id: "person" }
const compiled = (intent: doom.Intent, measure?: doom.Measure) => {
  let made = 0
  const session = doom.intentSession(grown.doom, {
    author,
    once: "once",
    mint: () => doom.nodeId(`m:${String((made += 1))}`),
    placement: placementRules,
    starts: startRules,
  })
  const step = session.step(intent, false, measure).next()
  if (!step.done) throw new Error("unexpected bake")
  if ("refused" in step.value) throw new Error(`refused ${JSON.stringify(step.value)}`)
  return step.value.changedWrites
}

it(
  "lays out the texts a move reaches a few at a time, handing the thread back between them, to the same writes",
  { timeout: 60_000 },
  async () => {
    for (const intent of [
      { op: "move", targets: moved, box: { x: 20, y: 20 } },
      { op: "group", targets: moved.slice(0, 100) },
    ] as doom.Intent[]) {
      let turns = 0
      let laying = true
      const count = () => {
        turns += 1
        if (laying) setImmediate(count)
      }
      setImmediate(count)
      let measured = 0
      const estimate = doom.measureWith({})
      const counted: doom.Measure = (...args) => {
        measured += 1
        return estimate(...args)
      }
      const ahead = await laidAhead(grown.doom, intent, counted)
      laying = false
      const reached = "box" in intent ? moved.length : 100
      expect(turns).toBeGreaterThanOrEqual(Math.floor((reached * lines) / 2_000))
      const before = measured
      expect(compiled(intent, ahead)).toEqual(compiled(intent))
      expect(measured).toBe(before)
    }
  },
)

it(
  "hands the thread back between long texts of one paragraph as it does between texts of many lines",
  { timeout: 60_000 },
  async () => {
    const chars = "revenue grew in every region ".repeat(276).slice(0, 7_990)
    const wordy = Array.from({ length: 40 }, (_, at): doom.TreeNode => ({
      type: "shape",
      name: `w${String(at)}`,
      props: {
        box: { x: at, y: 10, w: 400, h: 60, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        text: { chars, spans: [], paras: [{}], style: "body", resize: "height", alignV: "top" },
      },
    }))
    const planted = doom.doomFromTree({ theme: testTheme, slides: [{ children: wordy }] })
    const targets = Array.from({ length: 40 }, (_, at) => planted.ids[`w${String(at)}`]!)
    let turns = 0
    let laying = true
    const count = () => {
      turns += 1
      if (laying) setImmediate(count)
    }
    setImmediate(count)
    await laidAhead(planted.doom, { op: "move", targets, box: { x: 20, y: 20 } } as doom.Intent, undefined)
    laying = false
    expect(turns).toBeGreaterThanOrEqual(targets.length / 4 - 1)
  },
)

it(
  "lays out many small top layers in a few passes over the slide, not one pass each",
  { timeout: 60_000 },
  async () => {
    const shapes = Array.from({ length: 1_000 }, (_, at): doom.TreeNode => ({
      type: "shape",
      name: `s${String(at)}`,
      props: { box: { x: at, y: 10, w: 40, h: 40, rotation: 0, flipH: false, flipV: false } },
    }))
    const planted = doom.doomFromTree({ theme: testTheme, slides: [{ children: shapes }] })
    const slide = planted.slides[0]!
    let read = 0
    const children = new Proxy(planted.doom.children, {
      get(target, key) {
        const value = Reflect.get(target, key, target) as unknown
        if (key !== "get" || typeof value !== "function")
          return typeof value === "function" ? value.bind(target) : value
        return (id: doom.NodeId) => {
          if (id === slide) read += 1
          return (value as (id: doom.NodeId) => unknown).call(target, id)
        }
      },
    })
    const view = { ...planted.doom, children } as doom.Doom
    const targets = Array.from({ length: 1_000 }, (_, at) => planted.ids[`s${String(at)}`]!)
    await laidAhead(view, { op: "move", targets, box: { x: 20, y: 20 } } as doom.Intent, undefined)
    expect(read).toBeLessThanOrEqual(30)
  },
)

it(
  "measures the texts of a group that hugs them a few at a time before laying the group out, to the same writes",
  { timeout: 60_000 },
  async () => {
    const chars = "revenue grew in every region ".repeat(276).slice(0, 7_990)
    const wordy = Array.from({ length: 40 }, (_, at): doom.TreeNode => ({
      type: "shape",
      name: `w${String(at)}`,
      props: {
        box: { x: at, y: 10, w: 400, h: 60, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        text: { chars, spans: [], paras: [{}], style: "body", resize: "height", alignV: "top" },
      },
    }))
    const group: doom.TreeNode = {
      type: "frame",
      name: "group",
      props: {
        box: { x: 0, y: 0, w: 1800, h: 1000, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "hug", h: "hug" },
      },
      children: wordy,
    }
    const planted = doom.doomFromTree({ theme: testTheme, slides: [{ children: [group] }] })
    const intent = { op: "move", targets: [planted.ids.w3!], box: { x: 20, y: 20 } } as doom.Intent
    let turns = 0
    let laying = true
    const count = () => {
      turns += 1
      if (laying) setImmediate(count)
    }
    setImmediate(count)
    let measured = 0
    const estimate = doom.measureWith({})
    const counted: doom.Measure = (...args) => {
      measured += 1
      return estimate(...args)
    }
    const ahead = await laidAhead(planted.doom, intent, counted)
    laying = false
    expect(turns).toBeGreaterThanOrEqual(wordy.length / 4 - 1)
    const step = (measure?: doom.Measure) => {
      let made = 0
      const session = doom.intentSession(planted.doom, {
        author,
        once: "once",
        mint: () => doom.nodeId(`m:${String((made += 1))}`),
        placement: placementRules,
        starts: startRules,
      })
      const said = session.step(intent, false, measure).next()
      if (!said.done || "refused" in said.value) throw new Error("unexpected answer")
      return said.value.changedWrites
    }
    const before = measured
    expect(step(ahead)).toEqual(step())
    expect(measured).toBe(before)
  },
)

it(
  "lays out the texts a remove frees lines from a few at a time, to the same writes and nothing left to measure",
  { timeout: 60_000 },
  async () => {
    const chars = "revenue grew in every region ".repeat(276).slice(0, 7_990)
    const box = (at: number) => ({ x: at, y: 10, w: 400, h: 60, rotation: 0, flipH: false, flipV: false })
    const planted = doom.doomFromTree({
      theme: testTheme,
      slides: [
        {
          children: [
            ...Array.from({ length: 40 }, (_, at): doom.TreeNode => ({
              type: "shape",
              name: `w${String(at)}`,
              props: {
                box: box(at),
                sizing: { w: "fixed", h: "hug" },
                text: { chars, spans: [], paras: [{}], style: "body", resize: "height", alignV: "top" },
              },
            })),
            { type: "shape", name: "hub", props: { box: box(900) } },
            ...Array.from({ length: 40 }, (_, at): doom.TreeNode => ({
              type: "shape",
              props: (ids: Readonly<Record<string, doom.NodeId>>) => ({
                geometry: {
                  kind: "line" as const,
                  start: { node: ids.hub!, site: "c" as const },
                  end: { node: ids[`w${String(at)}`]!, site: "t" as const },
                  route: "elbow" as const,
                  arrows: ["none", "arrow"] as const,
                },
              }),
            })),
          ],
        },
      ],
    })
    const removed = Array.from({ length: 20 }, (_, at) => planted.ids[`w${String(at)}`]!)
    const intent = { op: "remove", targets: removed } as doom.Intent
    let turns = 0
    let laying = true
    const count = () => {
      turns += 1
      if (laying) setImmediate(count)
    }
    setImmediate(count)
    let measured = 0
    const estimate = doom.measureWith({})
    const counted: doom.Measure = (...args) => {
      measured += 1
      return estimate(...args)
    }
    const ahead = await laidAhead(planted.doom, intent, counted)
    laying = false
    expect(turns).toBeGreaterThanOrEqual(removed.length / 4 - 1)
    const step = (measure?: doom.Measure) => {
      let made = 0
      const session = doom.intentSession(planted.doom, {
        author,
        once: "once",
        mint: () => doom.nodeId(`m:${String((made += 1))}`),
        placement: placementRules,
        starts: startRules,
      })
      const said = session.step(intent, false, measure).next()
      if (!said.done || "refused" in said.value) throw new Error("unexpected answer")
      return said.value.changedWrites
    }
    const before = measured
    expect(step(ahead)).toEqual(step())
    expect(measured).toBe(before)
  },
)

it(
  "lays out nothing ahead for a remove or replace inside a group that frees no line's end",
  { timeout: 60_000 },
  async () => {
    const chars = "revenue grew in every region ".repeat(276).slice(0, 7_990)
    const wordy = Array.from({ length: 40 }, (_, at): doom.TreeNode => ({
      type: "shape",
      name: `w${String(at)}`,
      props: {
        box: { x: at, y: 10, w: 400, h: 60, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        text: { chars, spans: [], paras: [{}], style: "body", resize: "height", alignV: "top" },
      },
    }))
    const group: doom.TreeNode = {
      type: "frame",
      name: "group",
      props: {
        box: { x: 0, y: 0, w: 1800, h: 1000, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "hug", h: "hug" },
      },
      children: wordy,
    }
    const planted = doom.doomFromTree({ theme: testTheme, slides: [{ children: [group] }] })
    for (const intent of [
      { op: "remove", targets: [planted.ids.w3!] },
      { op: "replace", target: planted.ids.w4!, kind: "text", text: "Revenue" },
    ] as doom.Intent[]) {
      let measured = 0
      const estimate = doom.measureWith({})
      await laidAhead(planted.doom, intent, (...args) => {
        measured += 1
        return estimate(...args)
      })
      expect(measured).toBe(0)
      expect(charsAhead(planted.doom, intent)).toBe(0)
    }
  },
)
