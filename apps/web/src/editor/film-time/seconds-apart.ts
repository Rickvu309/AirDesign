const steps = [1, 2, 5, 10, 15, 30, 60, 120, 300]
const room = 44

export const secondsApart = (secondWidth: number): number => steps.find((step) => step * secondWidth >= room) ?? 600
