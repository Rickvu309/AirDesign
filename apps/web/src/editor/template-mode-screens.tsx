import { EditorSample, airaSamples } from "@/editor/editor-sample"
import { scrubbedTemplateEdit } from "@/editor/template-mode-sample"

export const templateModeRoutes = {
  postExportNudge: "/screens/s51-01-templates-editor-post-export-nudge",
  templateEditor: "/screens/s52-01-templates-editor-template-mode",
} as const

export const screens = {
  [templateModeRoutes.postExportNudge]: () => (
    <EditorSample start={{ panel: "design", aira: airaSamples.done, postExport: true }} />
  ),
  [templateModeRoutes.templateEditor]: () => (
    <EditorSample
      edit={scrubbedTemplateEdit}
      start={{ panel: "design", aira: airaSamples.done, templateAccess: "restricted" }}
    />
  ),
}
