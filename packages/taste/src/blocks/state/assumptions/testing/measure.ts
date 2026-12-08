import { ratedRowMeasures } from "../../../../testing/measures/rated-rows.js"

const measured = ratedRowMeasures("Assumption")

export const assumptions = { "as-rows": measured.rows, "as-words-max": measured.wordsMax }
