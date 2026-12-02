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
    return (
      <Dialog open>
        <FeedbackContent
          state={{ kind: "limit", note: "You can send feedback again on 2026-12-03 at 15:45:00 UTC." }}
          text={report}
        />
      </Dialog>
    )
  },
}
