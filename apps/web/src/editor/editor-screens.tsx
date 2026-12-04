import * as doom from "@airdesign/doom"
import { exportRoutes } from "@/export/export-routes"
import { shareSamples } from "@/export/share-samples"
import { editorRoutes } from "./editor-routes"
import { airaSamples, EditorSample, groupedSample, sampleText, saveSamples } from "./editor-sample"
import { gridLayout } from "@/editing/grid-layout"
import { fittedGridCards } from "@/editing/grid-camera"

const gridRoom = { width: 1470, height: 923 - 96 - 76 }

function titleZoomed() {
  let next = 0
  const groups = groupedSample.groups.map((size) =>
    Array.from({ length: size }, () => doom.nodeId(`s:${String(next++)}`)),
  )
  const size = groupedSample.size
  return fittedGridCards(gridLayout(groups, { width: size.w, height: size.h }), [0], gridRoom) ?? undefined
}

const zoomed = titleZoomed()

export const screens = {
  [editorRoutes.agentWorking]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.working }} />,
  [editorRoutes.agentComplete]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.done }} />,
  [editorRoutes.agentLong]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.long }} />,
  [editorRoutes.agentDraftFiles]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.draftFiles }} />,
  [editorRoutes.agentSentFiles]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.sentFiles }} />,
  [editorRoutes.agentEmptyStarters]: () => <EditorSample empty start={{ panel: "agent" }} />,
  [editorRoutes.agentDeckStarters]: () => <EditorSample start={{ panel: "agent" }} />,
  [editorRoutes.agentSelection]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.selection }} />,
  [editorRoutes.agentQueue]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.queue }} />,
  [editorRoutes.agentQuestion]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.question }} />,
  [editorRoutes.agentAnswered]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.answered }} />,
  [editorRoutes.agentResume]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.resumable }} />,
  [editorRoutes.agentNotify]: () => (
    <EditorSample start={{ panel: "agent", aira: { ...airaSamples.working, requestNotification: () => undefined } }} />
  ),
  [editorRoutes.agentOutline]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.outline }} />,
  [editorRoutes.agentProgress]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.progress }} />,
  [editorRoutes.agentSummary]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.summary }} runEdited />,
  [editorRoutes.agentThinking]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.thinking }} />,
  [editorRoutes.agentStreaming]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.streaming }} />,
  [editorRoutes.agentSteps]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.steps }} />,
  [editorRoutes.agentWordHop]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.wordHop }} />,
  [editorRoutes.agentReconnecting]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.reconnecting }} />,
  [editorRoutes.designPanel]: () => <EditorSample start={{ panel: "design", aira: airaSamples.done }} />,
  [editorRoutes.shapes]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.done, shapes: "tray" }} />,
  [editorRoutes.shapesExpanded]: () => (
    <EditorSample start={{ panel: "agent", aira: airaSamples.done, shapes: "grid" }} />
  ),
  [editorRoutes.text]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.done, tool: "text" }} />,
  [editorRoutes.textFormat]: () => (
    <EditorSample
      start={{ panel: "agent", aira: airaSamples.done, ...(sampleText === undefined ? {} : { editing: sampleText }) }}
    />
  ),
  [editorRoutes.runFailed]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.failed }} />,
  [editorRoutes.agentOverloaded]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.overloaded }} />,
  [editorRoutes.agentConnectionLost]: () => (
    <EditorSample start={{ panel: "agent", aira: airaSamples.connectionLost }} />
  ),
  [editorRoutes.agentTurnOpen]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.turnOpen }} />,
  [editorRoutes.agentCutOff]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.cutOff }} />,
  [editorRoutes.agentOutOfUsage]: () => <EditorSample start={{ panel: "agent", aira: airaSamples.limit }} />,
  [editorRoutes.offline]: () => (
    <EditorSample start={{ panel: "agent", aira: airaSamples.done, save: saveSamples.offline }} />
  ),
  [editorRoutes.setAside]: () => (
    <EditorSample start={{ panel: "agent", aira: airaSamples.done, save: saveSamples.setAside }} />
  ),
  [editorRoutes.unreached]: () => (
    <EditorSample start={{ panel: "agent", aira: airaSamples.done, save: saveSamples.unreached }} />
  ),
  [editorRoutes.setAsideTooLarge]: () => (
    <EditorSample start={{ panel: "agent", aira: airaSamples.done, save: saveSamples.setAsideTooLarge }} />
  ),
  [editorRoutes.gridFit]: () => <EditorSample start={{ grid: {} }} />,
  [editorRoutes.gridPicked]: () => <EditorSample start={{ grid: { picked: [0, 2, 3] } }} />,
  [editorRoutes.gridZoomed]: () => <EditorSample start={{ grid: zoomed === undefined ? {} : { camera: zoomed } }} />,
  [editorRoutes.gridMenu]: () => <EditorSample start={{ grid: { menu: 3 } }} />,
  [exportRoutes.pdf]: () => <EditorSample start={{ panel: "agent", export: "choosing", share: shareSamples.deck }} />,
  [exportRoutes.shareDeck]: () => (
    <EditorSample start={{ panel: "design", aira: airaSamples.done, export: "share", share: shareSamples.deck }} />
  ),
  [exportRoutes.shareMakeTemplate]: () => (
    <EditorSample
      start={{ panel: "design", aira: airaSamples.done, export: "share", share: shareSamples.makingTemplate }}
    />
  ),
  [exportRoutes.shareViewOnly]: () => (
    <EditorSample start={{ viewOnly: true, export: "share", share: shareSamples.viewer }} />
  ),
  [exportRoutes.shareTemplateCommunity]: () => (
    <EditorSample
      start={{ panel: "design", aira: airaSamples.done, export: "share", share: shareSamples.templateCommunity }}
    />
  ),
  [exportRoutes.shareTemplateEveryone]: () => (
    <EditorSample
      start={{ panel: "design", aira: airaSamples.done, export: "share", share: shareSamples.templateEveryone }}
    />
  ),
  [exportRoutes.shareTemplateUnpublished]: () => (
    <EditorSample
      start={{ panel: "design", aira: airaSamples.done, export: "share", share: shareSamples.templateUnpublished }}
    />
  ),
  [exportRoutes.failed]: () => <EditorSample start={{ panel: "agent", export: "failed", share: shareSamples.deck }} />,
}
