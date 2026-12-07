import adapter, { goldFolder } from "./tooling/skiair/adapter.mjs"

export default { adapter, concurrency: 1, gold: [`${goldFolder}/**/*.gold.json`] }
