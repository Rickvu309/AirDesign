import { isText, type Layer } from "../../../../testing/layers.js"

const percent = 100

export const useOfFunds = {
  "use-of-funds-pie-span": (layers: readonly Layer[]) => {
    const donut = layers.find(({ name }) => name === "Donut")
    const amounts = layers.filter(isText).filter(({ name }) => name === "Amount and share")
    return donut === undefined || amounts.length === 0
      ? []
      : [(donut.box.w / (Math.max(...amounts.map(({ right }) => right)) - donut.box.x)) * percent]
  },
}
