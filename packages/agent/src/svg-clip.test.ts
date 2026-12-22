import { expect, it } from "vitest"
import { svgTree } from "./testing/svg-tree.js"

it("crops a group to a circle with a mask shape a person could have drawn", async () => {
  const { answer, top } = await svgTree(
    `<svg viewBox="0 0 200 200"><defs><clipPath id="avatar"><circle cx="100" cy="100" r="80"/></clipPath></defs><g id="Portrait" clip-path="url(#avatar)"><rect width="200" height="200" fill="var(--accent1)"/><circle cx="100" cy="80" r="40" fill="var(--background)"/><rect x="40" y="130" width="120" height="70" rx="20" fill="var(--background)"/></g></svg>`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const [portrait] = top!.children
  expect(portrait).toMatchObject({ type: "frame", name: "Portrait" })
  const [mask, ...content] = portrait!.children
  expect(mask).toMatchObject({
    type: "shape",
    name: "avatar",
    box: { x: 20, y: 20, w: 160, h: 160 },
    props: { mask: true, geometry: { kind: "ellipse" } },
  })
  expect(content.map((layer) => layer.props.mask ?? false)).toEqual([false, false, false])
  expect(content[0]).toMatchObject({ box: { x: 0, y: 0, w: 200, h: 200 } })
})

it("turns a rect clip on a group into a clipping frame with the clip's corners", async () => {
  const { answer, top } = await svgTree(
    `<svg viewBox="0 0 300 200"><clipPath id="window"><rect x="50" y="40" width="200" height="120" rx="16"/></clipPath><g clip-path="url(#window)"><rect width="300" height="200" fill="var(--accent1)"/><circle cx="250" cy="160" r="60" fill="var(--accent2)"/></g></svg>`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  expect(top!.children).toHaveLength(1)
  const [frame] = top!.children
  expect(frame).toMatchObject({ type: "frame", box: { w: 200, h: 120 }, props: { clip: true, radius: 16 } })
  expect(frame!.children.map((layer) => layer.box)).toEqual([
    { x: -50, y: -40, w: 300, h: 200 },
    { x: 140, y: 60, w: 120, h: 120 },
  ])
})

it("sizes an objectBoundingBox clip to the clipped element", async () => {
  const { answer, top } = await svgTree(
    `<svg viewBox="0 0 400 200"><clipPath id="pill" clipPathUnits="objectBoundingBox"><ellipse cx="0.5" cy="0.5" rx="0.5" ry="0.5"/></clipPath><clipPath id="half" clipPathUnits="objectBoundingBox"><rect width="0.5" height="1"/></clipPath><rect x="0" y="0" width="200" height="100" fill="var(--accent1)" clip-path="url(#pill)"/><rect x="200" y="100" width="200" height="100" fill="var(--accent2)" clip-path="url(#half)"/></svg>`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const [pill, half] = top!.children
  expect(pill).toMatchObject({ type: "frame", name: "Mask group" })
  expect(pill!.children[0]).toMatchObject({
    name: "pill",
    box: { x: 0, y: 0, w: 200, h: 100 },
    props: { mask: true, geometry: { kind: "ellipse" } },
  })
  expect(half).toMatchObject({
    type: "frame",
    name: "half",
    box: { x: 200, y: 100, w: 100, h: 100 },
    props: { clip: true },
  })
  expect(half!.children[0]).toMatchObject({ box: { x: 0, y: 0, w: 200, h: 100 } })
})

it("joins several clip shapes into one mask path", async () => {
  const { answer, top } = await svgTree(
    `<svg viewBox="0 0 200 100"><clipPath id="eyes"><circle cx="60" cy="50" r="30"/><path d="M110 20 L110 80 L170 80 L170 20 Z"/></clipPath><rect width="200" height="100" fill="var(--accent1)" clip-path="url(#eyes)"/></svg>`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const [group] = top!.children
  const masks = group!.children.filter((layer) => layer.props.mask === true)
  expect(masks).toHaveLength(1)
  expect(masks[0]).toMatchObject({ box: { x: 30, y: 20, w: 140, h: 60 }, props: { geometry: { kind: "path" } } })
})

it("clips every layer an element turns into", async () => {
  const squares = Array.from({ length: 400 }, (_, i) => `M${(i % 20) * 10} ${Math.floor(i / 20) * 10}h5v5h-5Z`).join("")
  const { answer, top } = await svgTree(
    `<svg viewBox="0 0 200 200"><clipPath id="c"><rect x="0" y="0" width="100" height="100"/></clipPath><path d="${squares}" fill="var(--accent1)" clip-path="url(#c)"/></svg>`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  expect(top!.children).toHaveLength(1)
  const [frame] = top!.children
  expect(frame).toMatchObject({ props: { clip: true }, box: { w: 100, h: 100 } })
  expect(frame!.children.length).toBeGreaterThan(1)
  expect(frame!.children.every((layer) => layer.type === "shape")).toBe(true)
})

it("leaves content unclipped and says so when the clip names nothing", async () => {
  const { answer, top, notes } = await svgTree(
    `<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="var(--accent1)" clip-path="url(#missing)"/></svg>`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  expect(top!.children).toMatchObject([{ type: "shape", box: { w: 100, h: 100 } }])
  expect(notes).toEqual([expect.stringContaining("url(#missing)")])
})

it("clips a use in the space its x and y move it to", async () => {
  const { answer, top } = await svgTree(
    `<svg viewBox="0 0 200 100"><defs><clipPath id="c"><rect width="50" height="50"/></clipPath><rect id="t" width="80" height="80" fill="var(--accent1)"/></defs><use href="#t" x="100" y="10" clip-path="url(#c)"/></svg>`,
  )
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const [frame] = top!.children
  expect(frame).toMatchObject({ props: { clip: true }, box: { w: 50, h: 50 } })
  expect(frame!.children[0]).toMatchObject({ box: { x: 0, y: 0, w: 80, h: 80 } })
})
