import { creditsRoutes } from "@/credits/credits-routes"
import { CreditsHistoryScreen } from "@/credits/screens/credits-history"
import { LimitReached } from "@/credits/screens/limit-reached"

export const screens = {
  [creditsRoutes.limit]: LimitReached,
  [creditsRoutes.history]: CreditsHistoryScreen,
}
