---
name: photo
description: "Run before changing a photo: straighten it, fix its light, match its look to another photo, cut out its subject, stand it on a shadow, or erase something from it. The original always stays."
---

# Improve a photo

`photo({ target, ...parts })` edits the photo a picture layer shows and puts the result in the same layer. The layer keeps its box, its crop and its place. The original file stays, so every edit can be changed or taken back.

## When to edit, and when to leave it alone

Look at the photo on its slide first. Name the fault before you pick a part.

- It is dull, dark, hazy or has a color cast: `light: "auto"`.
- A horizon or a wall leans: `straighten`. Leave a lean the photographer chose.
- Photos that sit side by side do not belong together: pick the best one and give each other one `look` with that one's id.
- One object is the message and its background is noise: `cutOut`, then `shadow` when it should stand on the ground.
- A wire, a bin or a stain takes the eye: `erase`.

Leave it alone when nothing is wrong. A photo that is dark, warm or pale on purpose is not a fault. Never erase or change what the photo is evidence of, such as damage, a person, a label or a measurement. Never cut out a photo whose place matters.

## Parts

- `light`: `"auto"`, or `{ exposure, contrast, warmth, saturation }`, each from -100 to 100. Start within 20.
- `look`: the id of another picture layer. It sets light and color together, so it needs no `light: "auto"`.
- `straighten`: degrees from -15 to 15. More than 0 turns the photo clockwise. The edge is cropped in, so no corner is empty.
- `cutOut`: `true`, `{ subject: "hair" }` when loose hair, fur or feathers make the edge, and for a plate or bowl of food, `{ subject: "glass" }` for glass and other see-through things, or `{ box: { x, y, w, h } }` around the subject when there are several.
- `erase`: marks to clear, each `{ box: { x, y, w, h } }` or `{ points: [[x, y], ...], width }`. New marks join the earlier ones.
- `shadow`: `"left"`, `"right"` or `"above"`, the side the light comes from, or `{ light, strength }` with a strength from 0.3 to 1.5. It adds a layer named after the picture right under it. Use the side the light in the photo comes from, and the same side for every object on the slide.

Boxes and points are fractions of the original photo, from 0 to 1.

Each call adds to the parts already there. `false` drops one part. `original: true` alone goes back to the original photo and takes its shadow away. A copy of the deck or a template holds only the edited photo, so there it cannot go back. `get({ target })` shows the parts a photo has in `photo`.

```js
const [mug, jug] = get({ target: slide }).children;
photo({ target: mug, cutOut: true, light: "auto", shadow: "left" });
photo({ target: jug, look: mug, cutOut: true, shadow: "left" });
screenshot({ target: slide });
```

A shadow does not follow its picture. Move both together with `move({ targets, box })`, and send `shadow` again after a new size, straighten or cut-out.

## Look at the result

Take the screenshot in the same call and check: hair, handles and thin parts are whole, no strip of the old background is left at the edge, the shadow touches the object where it stands, skin and white still look true, and nothing smeared is left where you erased. Fix the part that fails or drop it. If a cut-out loses a part or keeps background, try once with the other of `cutOut: true` and `{ subject: "hair" }`, or with a box. If it fails again, keep the photo with its background and crop it instead.

If an answer says a photo is still being worked on, send the same call again. If it says a part is not available, use the other parts and tell the person.
