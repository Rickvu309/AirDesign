# Canvas

The words for picking, moving and painting layers on the slide, following Figma Slides.

## Language

**drag**:
Moving the selection with the pointer held down. It lands as one edit when the pointer comes up.
_Avoid_: move gesture, pointer move

**resting box**:
The box a layer has when no gesture holds it. During a drag the canvas shows the dragged box instead.
_Avoid_: settled box, committed box, saved box

**shape tool**:
The tool that draws a shape where a person drags or clicks on the slide, as Figma's shape tools do.
_Avoid_: shape insert, drop a shape

**line end drag**:
Dragging one end of a line or connector.
_Avoid_: aim preview, dashed preview

**duplicate**:
A copy of a layer made in place on its own slide (`duplicateWrites`).
_Avoid_: clone (in product copy), copy-paste

**paste**:
Layers copied or cut in the editor and put back on a slide (`pasteWrites`).
_Avoid_: clone (in product copy)

**painted ahead**:
An edit the canvas shows before the device has stored it.
_Avoid_: optimistic update, preview, pending paint

**marquee**:
The rectangle a person drags from empty space to select the unlocked top-level layers it touches. With Cmd or Ctrl held it selects every unlocked leaf layer it touches, at any depth.
_Avoid_: lasso, rubber-band, drag box

**deep select**:
Picking a layer inside a group or frame directly, with Cmd or Ctrl held.
_Avoid_: direct select, pierce

**hover outline**:
The outline around the layer a click would select while the pointer rests over it.
_Avoid_: hover ring, highlight border
