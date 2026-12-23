import { blockDefinitions } from "./block-names.js"
import { isOffered } from "./block-renames.js"

export const offeredBlocks = () => [...blockDefinitions.values()].filter(({ name }) => isOffered(name))
