import { choice, emphasis, text } from "../tree/index.js"

const sites = choice(["t", "r", "b", "l", "c"], "c")

export const leaderProps = {
  name: text("Leader"),
  from: text(""),
  to: text(""),
  fromSite: sites,
  toSite: sites,
  start: choice(["none", "dot", "arrow"], "none"),
  end: choice(["none", "arrow"], "none"),
  backing: choice(["none", "photo", "drawing"], "none"),
  emphasis,
}
