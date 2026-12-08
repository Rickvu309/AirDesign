import uk from "../../files/maps/uk.json" with { type: "json" }
import world from "../../files/maps/world.json" with { type: "json" }
import { fixedFacts } from "./fixed-facts.js"

export const radiansOfDegrees = (degrees: number) => degrees * (Math.PI / fixedFacts.longitudeLimitDegrees)

export type MapBounds = {
  readonly west: number
  readonly south: number
  readonly east: number
  readonly north: number
}

export type MapRegion = {
  readonly code: string
  readonly name: string
  readonly bounds: MapBounds
  readonly outline: string
}

export const worldCountries: readonly MapRegion[] = world
export const ukRegions: readonly MapRegion[] = uk
export const ukMapLicence =
  "licensed under the Open Government Licence v.3.0. Contains OS data © Crown copyright and database right 2025."
export const ukMapAttribution = `Source: Office for National Statistics ${ukMapLicence}`
