import { Dialog } from "@/components/ui/dialog"
import { FeedbackContent } from "./feedback-dialog"

const report = "The slide preview jumped.\nIt happened when I opened a deck."

export const screens = {
  "/screens/s81-04-account-feedback-empty": function FeedbackEmpty() {
    return (
      <Dialog open>
        <FeedbackContent state={{ kind: "editing" }} text="" />
      </Dialog>
    )
  },
  "/screens/s81-05-account-feedback-sending": function FeedbackSending() {
    return (
      <Dialog open>
        <FeedbackContent state={{ kind: "sending" }} text={report} />
      </Dialog>
    )
  },
  "/screens/s81-06-account-feedback-sent": function FeedbackSent() {
    return (
      <Dialog open>
        <FeedbackContent state={{ kind: "sent" }} text="" />
      </Dialog>
    )
  },
  "/screens/s81-07-account-feedback-failed": function FeedbackFailed() {
    return (
      <Dialog open>
        <FeedbackContent state={{ kind: "failed" }} text={report} />
      </Dialog>
    )
  },
  "/screens/s81-08-account-feedback-limit": function FeedbackLimit() {
    const retryAt = new Date()
    retryAt.setDate(retryAt.getDate() + 1)
    retryAt.setHours(15, 45, 0, 0)
    return (
      <Dialog open>
        <FeedbackContent state={{ kind: "limit", retryAt }} text={report} />
      </Dialog>
    )
  },
}
