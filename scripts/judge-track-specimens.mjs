export function trackSpecimens(kit) {
  const thickness = kit.number("{part.track.thickness}")
  const band = kit.number("{part.track.band.thickness}")
  const stepThickness = kit.number("{part.track.stepThickness}")
  const pin = kit.number("{part.point.pin}")
  const stepDot = kit.number("{part.status-mark.step.dot}")
  const currentDot = kit.number("{part.status-mark.step.current}")
  const stepGap = kit.number("{part.step-indicator.space}")
  const hole = kit.number("{layout.region.gauge.holeShare}")
  const height = 132
  const at = (x, y, w, h, height = "fixed") => ({
    absolute: true,
    box: { x, y, w, h, rotation: 0, flipH: false, flipV: false },
    sizing: { w: "fixed", h: height },
  })
  return [
    [232, 144],
    [340, 176],
    [496, 208],
  ].flatMap(([span, diameter], column) => {
    const inset = 16
    const width = span + inset * 2
    const mid = width / 2
    const y = height / 2
    const rail = (props, from, to, y, h) => kit.part("track", props, at(from, y - h / 2, to - from, h))
    const point = (name, x, y, emphasis) =>
      kit.part("point", { name, treatment: "pin", emphasis }, at(x - pin / 2, y - pin / 2, pin, pin))
    const label = (text, y, size) =>
      kit.part("label", { name: text, text, size, align: "center" }, at(0, y, width, 0, "hug"))
    const sample = (name, children, { emphasis = "default", hard, empty } = {}) => ({
      props: { emphasis },
      hard,
      empty,
      column,
      node: {
        type: "frame",
        name,
        props: { ...at(0, 0, width, height), absolute: false },
        children,
      },
    })
    const steps = [inset, mid, width - inset]
    const stepClearance = stepDot / 2 + stepGap
    const currentClearance = currentDot / 2 + stepGap
    const arc = at(mid - diameter / 2, 0, diameter, diameter / 2)
    return [
      ...["default", "emphasised", "muted"].map((emphasis) =>
        sample(
          "Straight track",
          [
            rail({ emphasis }, inset, width - inset, y - 16, thickness),
            ...[
              ["Low", "left"],
              ["High", "right"],
            ].map(([text, align]) =>
              kit.part("label", { name: text, text, size: "caption", align }, at(inset, y - 2, span, 0, "hug")),
            ),
          ],
          { emphasis },
        ),
      ),
      sample(
        "Banded scale",
        [
          rail({ name: "Band", treatment: "band" }, inset, width - inset, 33, band),
          point("Start", width * 0.2, 33, "default"),
          point("Current position", mid, 33, "emphasised"),
          point("End", width * 0.8, 33, "default"),
          label("Manual review with a second approval", 66, "small"),
        ],
        { hard: "Long text" },
      ),
      sample(
        "Progress rail",
        [
          rail(
            { name: "Completed segment", treatment: "complete-step" },
            steps[0] + stepClearance,
            mid - currentClearance,
            y,
            stepThickness,
          ),
          rail(
            { name: "Pending segment", treatment: "pending-step" },
            mid + currentClearance,
            steps[2] - stepClearance,
            y,
            stepThickness,
          ),
          ...["done", "current", "later"].map((stepState, index) => {
            const w = stepState === "current" ? currentDot : stepDot
            return kit.part(
              "status-mark",
              { name: stepState, treatment: "step-dot", stepState },
              at(steps[index] - w / 2, y - stepDot / 2, w, stepDot),
            )
          }),
        ],
        { hard: "Empty text", empty: true },
      ),
      sample(
        "Dial track",
        [
          kit.part("track", { shape: "dial", hole }, arc),
          kit.part("slice", { name: "Reading arc", turn: "half", to: 0.482, hole, emphasis: "emphasised" }, arc),
          label("48.2%", diameter * 0.3 - 12, "body2"),
        ],
        { hard: "Number text" },
      ),
    ]
  })
}
