# Text

The words for the look of letters and lists, following Figma Slides.

## Language

**weight**:
How heavy a family's letters are, from Thin (100) to Black (900), named in `weightNames`. Regular and Bold are the family itself with the run's `bold` flag off or on.
_Avoid_: font style, boldness

**named face**:
The typeface that holds a weight other than Regular or Bold, named by the family and the weight, such as `Inter SemiBold`. A run stores it as its `font`.
_Avoid_: portable face

**list level**:
How deep a list item sits. A paragraph stores it as `level`.
_Avoid_: indent level, outline level, nesting

**list start**:
The number a numbered list counts from. A paragraph stores it as `startAt`, and leaves it out when it is 1.
_Avoid_: start number, first number, offset

**text resizing**:
How a text layer's box follows its words, the text's `resize`: `widthAndHeight` (Figma's Auto width), `height` (Auto height), `fixed` (Fixed size) or `truncate`.
_Avoid_: autosize, shrink-wrap

**Text tool**:
The tool that places text where a person clicks or drags on the slide, as Figma's Text tool does.
_Avoid_: text box tool, insert text

**placed text**:
Text the Text tool placed that has no characters yet. Nothing is stored until its first character.
_Avoid_: draft text, pending text

**emptied text**:
A stored text layer whose words a person deleted, or an agent set to none.
_Avoid_: blank text, cleared text

**text layer inset**:
The room between a text layer's box and its words, the text's `padding`.
_Avoid_: padding (in product copy), margin

**tabular figures**:
Digits that all take the width of a zero, so numbers in a column line up. A run stores them as `figures: "tabular"`.
_Avoid_: monospaced numbers, fixed-width digits

**fallback font**:
Geist, the family that paints characters a run's font lacks (`fallbackFont`).
_Avoid_: default font, system font (the machine's own fonts, which nothing measures)
