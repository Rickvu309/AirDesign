---
name: diagram
description: "Run before drawing a diagram people know by name: cloud architecture on AWS, Azure or Google Cloud, C4 or system architecture, microservices and events, sequence, entity relationship, deployment pipeline, states, user flow, user story map or user stories with acceptance criteria."
---

# Diagrams with a standard form

Engineers and product people read these by habit, so keep the form they expect. The craft is in what comes first and how cleanly the lines run.

## Every diagram

1. List every part, link, direction and condition the person gave. Draw each once, and check the finished slide against the list. Add nothing they did not give, unless they asked for a typical example.
2. Run the main path straight, left to right or top to bottom. Side work leaves it at a right angle.
{{deck}}
3. Put parts on a grid: one size for one kind, equal gaps, wide enough for the label on the line between them. Fill the slide below the title, and keep every word at `size.20` or more.
{{page}}
3. Put parts on a grid: one size for one kind, equal gaps, wide enough for the label on the line between them. Fill the space you give it, and keep every word at or above the smallest size for this page (`real-size`).
{{end}}
4. Join parts with `from` and `to` on their layers and `route: "elbow"`. A line never runs through a part, a word or a heading. When two lines meet one side, give each its own `along`.
5. Say on each line what passes and how, such as "books a slot, HTTPS", on a clear stretch of its own line.
6. Solid for a call someone waits for, dashed for an event, a copy or a failure path. Add a small key when both appear.

## Cloud

- Find each service with `icons({ query, pack: "aws" })` (or `azure`, `gcp`, `k8s`) and place it at 72 to 88 with no `stroke`: a stroke flattens the official tile. Put its name under it, then its job in a few words. No card around it.
- Nest the boundaries it really runs in, wide enough that no name inside crosses an edge, each a thin outline with its group icon and its name in the top left corner. Fill only the innermost, faintly. AWS: Cloud `#242F3E` with `aws/cloud-logo`, Region `#00A4A6` dashed with `aws/region`, VPC `#8C4FFF` with `aws/vpc-group`, Availability Zone `#00A4A6` dashed with no icon, public subnet `#7AA116` with `aws/public-subnet`, private subnet `#00A4A6` with `aws/private-subnet`.
- Users and other companies' systems sit outside the cloud. Route 53 and CloudFront sit in the cloud, outside the Region. S3, SQS, DynamoDB, Lambda, EventBridge, Secrets Manager and CloudWatch sit in the Region, outside the VPC. Load balancers and NAT gateways go in public subnets, servers and databases in private ones.
- Draw a part once in each zone it runs in. A part that spans zones, such as a load balancer, sits across their shared edge. Draw the copy line between a database and its replica. Put what several zones or regions share beside them, so no line passes through a boundary it does not belong to.

## C4 and services

- Every box holds a name, its kind and technology in brackets, such as "[Container: Node.js]", and one line on its job. People are at the top or left. One dashed boundary holds the system; what others run sits outside it, in grey.
- A database belongs to the service that owns it: place it beside or inside that service. Draw a topic or queue as its own part, between the one who publishes and those who listen. Stack the listeners in one column beside it, and put a second topic between its own two services, so no line goes around a box.

## Sequence

- One column for each participant in the order they first act, with a lifeline down from each. Time runs down in equal steps, and each message is one level line: solid for a call, dashed for its answer. A check or a value someone makes is a step of its own on their lifeline.
- Put steps that only happen sometimes in a frame with the condition in its corner, such as "alt: refresh token valid", and split it with a dashed line for "else".

## Entities

- Each entity is a table: its name on top, then one row for each main field with its type, keys marked PK and FK. End each line with crow's feet through `startArrow` and `arrow`: `exactly-one`, `zero-or-one`, `one-or-many`, `zero-or-many`.

## Pipelines and states

- Give each stage or environment a lane, such as Build, Staging and Production, with its name and tool at the left. Jobs that run together are stacked. A gate, a person's approval and a rollback each look different from a plain step.
- States are rounded boxes, with a dot for the start. Every arrow names what happens and who does it. Final states look final, and the states where something is still allowed, such as cancelling, share one marked area.

## User flow

- Show the screens people see, small but real, with the words that matter on them. Questions are diamonds with an answer on each way out. The path where all goes well runs straight; each failure drops below it, says what the person sees, and returns to where they carry on.

## Story map and user stories

- Story map: activities across the top, user tasks under them, then stories in one band for each release. Release 1 has at least one story under every activity, so a person can finish the whole job. A story is a short verb phrase. Leave a gap where there is no story.
- User stories: the epic on top, then a card for each story, "As a shopper, I want to print a label, so that I can post the item", with two or three checks someone could test under it. Draw what depends on what, and mark the story to build first.
