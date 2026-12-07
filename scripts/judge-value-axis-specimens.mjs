const blank = (ticks) => ticks.map((tick) => ({ ...tick, text: "" }))
const isMuted = ({ hard, props }) => hard === undefined && props.emphasis === "muted"

export function valueAxisSpecimens(kit, { collected }) {
  const kept = collected.filter((sample) => sample.hard !== "Empty text" && !isMuted(sample))
  const lines = collected.filter((sample) => isMuted(sample) && sample.block === "line")
  const scale = collected.find(
    ({ hard, block, props, raw }) =>
      hard === undefined && block === "pareto" && props.side === undefined && raw.causes?.length === 3,
  )
  const props = { ...scale.props, ticks: blank(scale.props.ticks) }
  const node = kit.part("value-axis", props)
  const plot = {
    ...scale.plot,
    children: scale.plot.children.map((child) => (child === scale.node ? node : child)),
  }
  return [...kept, ...lines, { ...scale, node, plot, props, hard: "Empty text", empty: true }]
}
