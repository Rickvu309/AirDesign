import { textFromMarkdown } from "@airdesign/doom"

import { type Child, drawBlock, type TemplateNode } from "../../block-tree.js"

export function plainAccent(label: TemplateNode, markdown: string): Child {
  const text = label.props?.text
  const marked = textFromMarkdown(markdown, "body").spans
  if (typeof text !== "object") throw new Error(`${label.name}: expected a text layer`)
  const spans = text.spans.map(({ bold, ...span }, at) =>
    marked[at]?.bold === true && bold !== undefined ? { ...span, bold } : span,
  )
  return drawBlock({ type: label.type, name: label.name, props: { ...label.props, text: { ...text, spans } } })
}

export function plainAccentIn(node: TemplateNode, name: string, markdown: string): TemplateNode {
  if (node.name === name) return plainAccent(node, markdown)
  const children = node.children?.map((child) => plainAccentIn(child, name, markdown))
  return children === undefined || children.every((child, at) => child === node.children![at])
    ? node
    : { ...node, children }
}
