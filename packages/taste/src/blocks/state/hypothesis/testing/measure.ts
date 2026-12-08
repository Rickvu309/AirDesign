import { ratedRowMeasures } from "../../../../testing/measures/rated-rows.js"

const measured = ratedRowMeasures("Hypothesis")

export const hypothesis = { "hy-count": measured.rows, "hy-words-max": measured.wordsMax }
