import { type Child, columnFrame, type LayoutFrame, originBox, rowFrame } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"

export function narrowed(kit: Kit, depth: number): Kit {
  const taken = 2 * depth * kit.number("{part.boundary.zone.inset}")
  return {
    ...kit,
    number: (reference) =>
      reference === "{layout.region.body.w}" ? kit.number(reference) - taken : kit.number(reference),
  }
}

export function beside(kit: Kit, children: readonly Child[]): Child {
  return rowFrame(
    "Hosts",
    { sizing: { w: "hug", h: "hug" }, gap: kit.number("{gap.group}"), align: "top-left" },
    children,
  )
}

export function hostFrame(kit: Kit, name: string, children: readonly Child[], icon = ""): Child {
  return kit.part("boundary", { name, outline: "zone", icon }, { sizing: { w: "hug", h: "hug" }, children })
}

export function stacked(kit: Kit, children: readonly Child[]): Child {
  return columnFrame(
    "Cluster parts",
    { sizing: { w: "hug", h: "hug" }, gap: kit.number("{gap.group}"), align: "top-left" },
    children,
  )
}

export function bodyFrame(name: string, children: readonly Child[]): LayoutFrame {
  return columnFrame(
    name,
    {
      box: originBox("{layout.region.body.w}", "{layout.region.body.h}"),
      sizing: { w: "fixed", h: "fixed" },
      gap: "{gap.group}",
      align: "center-center",
    },
    children,
  )
}

export function posterPage(
  kit: Kit,
  name: string,
  lines: readonly { readonly text: string; readonly size: "heading" | "small" }[],
  drawing: (kit: Kit) => Child,
  key?: { readonly child: Child; readonly height: number },
): LayoutFrame {
  const page = { w: kit.number("{sizing.zonePoster.w}"), h: kit.number("{sizing.zonePoster.h}") }
  const gap = kit.number("{layout.zonePoster.gap}")
  const shown = lines.filter(({ text }) => text.trim() !== "")
  const taken = shown.reduce(
    (sum, { text, size }) =>
      sum + Math.ceil(kit.labelSize(text, size === "heading" ? "heading" : "label", page.w).h) + gap,
    key === undefined ? 0 : key.height + gap,
  )
  const shorter: Kit = {
    ...kit,
    number: (reference) => (reference === "{sizing.zonePoster.h}" ? page.h - taken : kit.number(reference)),
  }
  return columnFrame(
    name,
    {
      box: originBox(page.w, page.h),
      sizing: { w: "fixed", h: "fixed", minW: page.w, minH: page.h },
      gap,
      align: "top-center",
    },
    [
      ...shown.map(({ text, size }) =>
        kit.part(
          "label",
          { name: size === "heading" ? "Finding" : "Environment", text, size, align: "center" },
          { box: originBox(page.w, 0), sizing: { w: "fixed", h: "hug" } },
        ),
      ),
      ...(key === undefined ? [] : [key.child]),
      drawing(shorter),
    ],
  )
}

export function within(kit: Kit, taken: { readonly w: number; readonly h: number }): Kit {
  return {
    ...kit,
    number: (reference) =>
      reference === "{sizing.zonePoster.w}"
        ? kit.number(reference) - taken.w
        : reference === "{sizing.zonePoster.h}"
          ? kit.number(reference) - taken.h
          : kit.number(reference),
  }
}

export function trimmed(frame: LayoutFrame): LayoutFrame {
  const bottom = Math.max(
    0,
    ...frame.children.map((child) => {
      const box = "props" in child && typeof child.props === "object" ? child.props.box : undefined
      return typeof box === "object" && typeof box.y === "number" && typeof box.h === "number" ? box.y + box.h : 0
    }),
  )
  const { box, sizing } = frame.props ?? {}
  return {
    ...frame,
    props: {
      ...frame.props,
      ...(typeof box === "object" ? { box: { ...box, h: bottom } } : {}),
      sizing: { w: "fixed", h: "fixed", ...(typeof sizing === "object" ? sizing : {}), minH: bottom },
    },
  }
}
