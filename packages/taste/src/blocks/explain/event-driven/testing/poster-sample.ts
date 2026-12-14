import type { Sample } from "../../../../testing/fixture.js"

const service = (name: string, layer: string, lane: string, technology: string, does: string, icon: string) => ({
  name,
  layer,
  lane,
  type: "",
  technology,
  does,
  icon,
})
const subscription = (name: string, lane: string, does: string) => ({
  name,
  layer: "Subscriptions",
  lane,
  type: "Subscription",
  technology: "Pub/Sub",
  does,
  icon: "gcp/pubsub",
})

export const eventDrivenPoster: Sample = {
  size: "poster",
  title: "Each order event reaches shipping and email through its own subscription",
  path: ["orders", "shipping-feed", "email-feed"],
  elements: [
    service("Checkout", "Publishers", "Orders", "Cloud Run", "Takes orders", "gcp/cloud-run"),
    service("Payments", "Publishers", "Orders", "Cloud Run", "Charges cards", "gcp/cloud-run"),
    service("Warehouse", "Publishers", "Stock", "Cloud Run", "Holds stock", "gcp/cloud-run"),
    {
      name: "orders",
      layer: "Topics",
      lane: "Orders",
      type: "Topic",
      technology: "Pub/Sub",
      does: "Order placed\nOrder paid",
      icon: "gcp/pubsub",
    },
    {
      name: "stock",
      layer: "Topics",
      lane: "Stock",
      type: "Topic",
      technology: "Pub/Sub",
      does: "Stock reserved\nStock low",
      icon: "gcp/pubsub",
    },
    subscription("shipping-feed", "Orders", "Keeps 7 days"),
    subscription("email-feed", "Orders", "Retries 5 times"),
    subscription("restock-feed", "Stock", "Filters Stock low"),
    service("Shipping", "Consumers", "Orders", "Cloud Run", "Books couriers", "gcp/cloud-run"),
    service("Email", "Consumers", "Orders", "Cloud Run", "Sends receipts", "gcp/cloud-run"),
    service("Restocking", "Consumers", "Stock", "Cloud Run", "Orders new stock", "gcp/cloud-run"),
  ],
  links: [
    { from: "Checkout", to: "orders", says: "Order placed", over: "Publish" },
    { from: "Payments", to: "orders", says: "Order paid", over: "Publish" },
    { from: "Warehouse", to: "stock", says: "Stock events", over: "Publish" },
    { from: "orders", to: "shipping-feed", says: "Order events", over: "Copy" },
    { from: "orders", to: "email-feed", says: "Order events", over: "Copy" },
    { from: "stock", to: "restock-feed", says: "Stock low only", over: "Filter" },
    { from: "shipping-feed", to: "Shipping", says: "Order events", over: "Pull" },
    { from: "email-feed", to: "Email", says: "Order events", over: "Push" },
    { from: "restock-feed", to: "Restocking", says: "Stock low", over: "Push" },
  ],
}
