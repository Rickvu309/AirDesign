import type { Dressing } from "@/christmas/season"
import { makeCostume } from "./costume"
import "./dressing.css"
import { openSledge } from "./sledge-scene"

export const dressing: Dressing = { makeCostume, openSledge }
