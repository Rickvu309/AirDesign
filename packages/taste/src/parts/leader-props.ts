import { choice, emphasis, text } from "../block-props.js"

const sites = choice(["t", "r", "b", "l", "c"], "c")

export const leaderProps = {
  name: text("Leader"),
  from: text(""),
  to: text(""),
  fromSite: sites,
  toSite: sites,
  start: choice(["none", "dot"], "none"),
  end: choice(["none", "arrow"], "none"),
  backing: choice(["none", "photo"], "none"),
  emphasis,
}
