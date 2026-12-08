import type { Sample } from "../../../../testing/fixture.js"

const service = (name: string, layer: string, technology: string, does: string, icon: string) => ({
  name,
  layer,
  type: "",
  technology,
  does,
  icon,
})
const subscription = (name: string, does: string) => ({
  name,
  layer: "Subscriptions",
  type: "Subscription",
  technology: "Pub/Sub",
  does,
  icon: "gcp/pubsub",
})

export const eventDrivenPoster: Sample = {
  size: "poster",
  title: "Order and stock events reach each consumer through its own subscription",
  elements: [
    service("Checkout", "Publishers", "Cloud Run", "Takes orders", "gcp/cloud-run"),
    service("Payments", "Publishers", "Cloud Run", "Charges cards", "gcp/cloud-run"),
    service("Warehouse", "Publishers", "Cloud Run", "Holds stock", "gcp/cloud-run"),
    {
      name: "orders",
      layer: "Topics",
      type: "Topic",
      technology: "Pub/Sub",
      does: "Order placed, Order paid",
      icon: "gcp/pubsub",
    },
    {
      name: "stock",
      layer: "Topics",
      type: "Topic",
      technology: "Pub/Sub",
      does: "Stock reserved, Stock low",
      icon: "gcp/pubsub",
    },
    subscription("shipping-sub", "Keeps 7 days"),
    subscription("email-sub", "Retries 5 times"),
    subscription("restock-sub", "Filters Stock low"),
    service("Shipping", "Consumers", "Cloud Run", "Books couriers", "gcp/cloud-run"),
    service("Email", "Consumers", "Cloud Run", "Sends receipts", "gcp/cloud-run"),
    service("Restocking", "Consumers", "Cloud Run", "Orders new stock", "gcp/cloud-run"),
  ],
  links: [
    { from: "Checkout", to: "orders", says: "Sends order placed", over: "send" },
    { from: "Payments", to: "orders", says: "Sends order paid", over: "send" },
    { from: "Warehouse", to: "stock", says: "Sends stock events", over: "send" },
    { from: "orders", to: "shipping-sub", says: "Copies order events", over: "fan-out" },
    { from: "orders", to: "email-sub", says: "Copies order events", over: "fan-out" },
    { from: "stock", to: "restock-sub", says: "Copies stock low", over: "filter" },
    { from: "shipping-sub", to: "Shipping", says: "Pulls order events", over: "pull" },
    { from: "email-sub", to: "Email", says: "Pushes order events", over: "push" },
    { from: "restock-sub", to: "Restocking", says: "Pushes stock low", over: "push" },
  ],
}
