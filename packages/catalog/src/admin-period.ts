export const adminPeriods = [7, 30, 90] as const
export type AdminPeriod = (typeof adminPeriods)[number]
export const adminDefaultPeriod: AdminPeriod = 7
