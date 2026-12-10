import { type Style, styles } from "../variables/index.js"

const pullRequestStyles: readonly string[] = ["house", "midnight"]

export const sweptStyles: readonly Style[] =
  process.env.AIRDESIGN_STYLES === "all" ? styles : styles.filter(({ id }) => pullRequestStyles.includes(id))
