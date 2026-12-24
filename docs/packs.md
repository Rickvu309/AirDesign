# Packs

`ts-packwerk docs --out` writes this page from every `pack.yml`, and `ts-packwerk docs --check` fails when it is stale.

```mermaid
flowchart TD
  subgraph p_layer_app["app"]
    p_apps_api_src["apps/api/src"]
    p_apps_web_src["apps/web/src"]
  end
  subgraph p_layer_feature["feature"]
    p_apps_api_src_account["apps/api/src/account"]
    p_apps_api_src_admin["apps/api/src/admin"]
    p_apps_api_src_aira["apps/api/src/aira"]
    p_apps_api_src_doom["apps/api/src/doom"]
    p_apps_api_src_mcp["apps/api/src/mcp"]
    p_apps_api_src_oauth["apps/api/src/oauth"]
    p_apps_api_src_picture["apps/api/src/picture"]
    p_apps_api_src_usage["apps/api/src/usage"]
    p_apps_api_src_waitlist["apps/api/src/waitlist"]
    p_apps_web_src_admin["apps/web/src/admin"]
    p_apps_web_src_aira["apps/web/src/aira"]
    p_apps_web_src_aira_aira_stage["apps/web/src/aira/aira-stage"]
    p_apps_web_src_connect["apps/web/src/connect"]
    p_apps_web_src_credits["apps/web/src/credits"]
    p_apps_web_src_daydream["apps/web/src/daydream"]
    p_apps_web_src_deck_view["apps/web/src/deck-view"]
    p_apps_web_src_decks["apps/web/src/decks"]
    p_apps_web_src_decks_aira_show["apps/web/src/decks/aira-show"]
    p_apps_web_src_editor["apps/web/src/editor"]
    p_apps_web_src_editor_canvas_gestures["apps/web/src/editor/canvas-gestures"]
    p_apps_web_src_editor_deck_session["apps/web/src/editor/deck-session"]
    p_apps_web_src_editor_design_panel["apps/web/src/editor/design-panel"]
    p_apps_web_src_editor_grid["apps/web/src/editor/grid"]
    p_apps_web_src_editor_guest["apps/web/src/editor/guest"]
    p_apps_web_src_editor_shell["apps/web/src/editor/shell"]
    p_apps_web_src_editor_slide_list["apps/web/src/editor/slide-list"]
    p_apps_web_src_editor_text["apps/web/src/editor/text"]
    p_apps_web_src_editor_viewer["apps/web/src/editor/viewer"]
    p_apps_web_src_export["apps/web/src/export"]
    p_apps_web_src_present["apps/web/src/present"]
    p_apps_web_src_samples["apps/web/src/samples"]
    p_apps_web_src_settings["apps/web/src/settings"]
    p_apps_web_src_templates["apps/web/src/templates"]
  end
  subgraph p_layer_shared["shared"]
    p_apps_api_src_signals["apps/api/src/signals"]
    p_apps_web_src_account["apps/web/src/account"]
    p_apps_web_src_design["apps/web/src/design"]
    p_apps_web_src_editing["apps/web/src/editing"]
  end
  subgraph p_layer_platform["platform"]
    p_apps_api_src_platform["apps/api/src/platform"]
    p_apps_web_src_components["apps/web/src/components"]
    p_apps_web_src_copy["apps/web/src/copy"]
    p_apps_web_src_lib["apps/web/src/lib"]
    p_apps_web_src_motion["apps/web/src/motion"]
  end
  subgraph p_layer_service["service"]
    p_packages_agent["packages/agent"]
    p_packages_live["packages/live"]
    p_packages_mcp["packages/mcp"]
  end
  subgraph p_layer_model["model"]
    p_packages_catalog["packages/catalog"]
    p_packages_pdf["packages/pdf"]
    p_packages_pptx["packages/pptx"]
    p_packages_render["packages/render"]
    p_packages_taste["packages/taste"]
  end
  subgraph p_layer_core["core"]
    p_packages_doom["packages/doom"]
    p_packages_fonts["packages/fonts"]
    p_packages_oauth["packages/oauth"]
    p_packages_theme["packages/theme"]
    p_packages_usage["packages/usage"]
  end
  p__["."]
  p__agents[".agents"]
  p__claude[".claude"]
  p__github[".github"]
  p_apps_api["apps/api"]
  p_apps_site["apps/site"]
  p_apps_web["apps/web"]
  p_apps_web_public["apps/web/public"]
  p_docs["docs"]
  p_packages_doom_src_findings["packages/doom/src/findings"]
  p_packages_doom_src_history["packages/doom/src/history"]
  p_packages_doom_src_instances["packages/doom/src/instances"]
  p_packages_doom_src_intents["packages/doom/src/intents"]
  p_packages_doom_src_layout["packages/doom/src/layout"]
  p_packages_doom_src_media["packages/doom/src/media"]
  p_packages_doom_src_model["packages/doom/src/model"]
  p_packages_doom_src_paths["packages/doom/src/paths"]
  p_packages_doom_src_redact["packages/doom/src/redact"]
  p_packages_taste_files["packages/taste/files"]
  p_packages_taste_src_families_backdrops["packages/taste/src/families/backdrops"]
  p_packages_taste_src_families_charts["packages/taste/src/families/charts"]
  p_packages_taste_src_families_city["packages/taste/src/families/city"]
  p_packages_taste_src_families_cloth["packages/taste/src/families/cloth"]
  p_packages_taste_src_families_creatures["packages/taste/src/families/creatures"]
  p_packages_taste_src_families_effects["packages/taste/src/families/effects"]
  p_packages_taste_src_families_elements["packages/taste/src/families/elements"]
  p_packages_taste_src_families_face["packages/taste/src/families/face"]
  p_packages_taste_src_families_figures["packages/taste/src/families/figures"]
  p_packages_taste_src_families_figures_solids["packages/taste/src/families/figures/solids"]
  p_packages_taste_src_families_flows["packages/taste/src/families/flows"]
  p_packages_taste_src_families_fx["packages/taste/src/families/fx"]
  p_packages_taste_src_families_graphs["packages/taste/src/families/graphs"]
  p_packages_taste_src_families_hair["packages/taste/src/families/hair"]
  p_packages_taste_src_families_ink["packages/taste/src/families/ink"]
  p_packages_taste_src_families_kit["packages/taste/src/families/kit"]
  p_packages_taste_src_families_labels["packages/taste/src/families/labels"]
  p_packages_taste_src_families_lettering["packages/taste/src/families/lettering"]
  p_packages_taste_src_families_machines["packages/taste/src/families/machines"]
  p_packages_taste_src_families_manga["packages/taste/src/families/manga"]
  p_packages_taste_src_families_maps["packages/taste/src/families/maps"]
  p_packages_taste_src_families_models["packages/taste/src/families/models"]
  p_packages_taste_src_families_nature["packages/taste/src/families/nature"]
  p_packages_taste_src_families_packed["packages/taste/src/families/packed"]
  p_packages_taste_src_families_peeps["packages/taste/src/families/peeps"]
  p_packages_taste_src_families_pictures["packages/taste/src/families/pictures"]
  p_packages_taste_src_families_pipelines["packages/taste/src/families/pipelines"]
  p_packages_taste_src_families_plots["packages/taste/src/families/plots"]
  p_packages_taste_src_families_props["packages/taste/src/families/props"]
  p_packages_taste_src_families_rows["packages/taste/src/families/rows"]
  p_packages_taste_src_families_services["packages/taste/src/families/services"]
  p_packages_taste_src_families_shapes["packages/taste/src/families/shapes"]
  p_packages_taste_src_families_sound["packages/taste/src/families/sound"]
  p_packages_taste_src_families_tables["packages/taste/src/families/tables"]
  p_packages_taste_src_families_time["packages/taste/src/families/time"]
  p_packages_taste_src_families_window["packages/taste/src/families/window"]
  p_packages_taste_src_families_zones["packages/taste/src/families/zones"]
  p_packages_taste_src_parts["packages/taste/src/parts"]
  p_packages_taste_src_tree["packages/taste/src/tree"]
  p_packages_taste_src_variables["packages/taste/src/variables"]
  p_packages_taste_src_variables_formats["packages/taste/src/variables/formats"]
  p_patches["patches"]
  p_plugins["plugins"]
  p_scripts["scripts"]
  p_specs["specs"]
  p_tests["tests"]
  p_tooling["tooling"]
  p_tooling_pdf["tooling/pdf"]
  p_apps_api_src --> p_apps_api_src_signals
  p_apps_api_src --> p_packages_doom
  p_apps_api_src --> p_apps_api_src_account
  p_apps_api_src --> p_apps_api_src_admin
  p_apps_api_src --> p_apps_api_src_aira
  p_apps_api_src --> p_apps_api_src_doom
  p_apps_api_src --> p_apps_api_src_mcp
  p_apps_api_src --> p_apps_api_src_oauth
  p_apps_api_src --> p_apps_api_src_platform
  p_apps_api_src --> p_apps_api_src_picture
  p_apps_api_src --> p_apps_api_src_usage
  p_apps_api_src --> p_apps_api_src_waitlist
  p_apps_api_src --> p_packages_agent
  p_apps_api_src --> p_packages_taste
  p_apps_api_src_account --> p_apps_api_src_doom
  p_apps_api_src_account --> p_apps_api_src_oauth
  p_apps_api_src_account --> p_apps_api_src_platform
  p_apps_api_src_account --> p_apps_api_src_signals
  p_apps_api_src_admin --> p_apps_api_src_aira
  p_apps_api_src_admin --> p_apps_api_src_doom
  p_apps_api_src_admin --> p_apps_api_src_oauth
  p_apps_api_src_admin --> p_apps_api_src_usage
  p_apps_api_src_admin --> p_apps_api_src_account
  p_apps_api_src_admin --> p_apps_api_src_platform
  p_apps_api_src_admin --> p_apps_api_src_signals
  p_apps_api_src_aira --> p_apps_api_src_signals
  p_apps_api_src_aira --> p_packages_agent
  p_apps_api_src_aira --> p_apps_api_src_account
  p_apps_api_src_aira --> p_apps_api_src_doom
  p_apps_api_src_aira --> p_apps_api_src_platform
  p_apps_api_src_aira --> p_apps_api_src_usage
  p_apps_api_src_doom --> p_apps_api_src_signals
  p_apps_api_src_doom --> p_packages_doom
  p_apps_api_src_doom --> p_packages_agent
  p_apps_api_src_doom --> p_apps_api_src_platform
  p_apps_api_src_doom --> p_apps_api_src_picture
  p_apps_api_src_doom --> p_apps_api_src_oauth
  p_apps_api_src_mcp --> p_packages_agent
  p_apps_api_src_mcp --> p_packages_mcp
  p_apps_api_src_oauth --> p_apps_api_src_signals
  p_apps_api_src_oauth --> p_apps_api_src_platform
  p_apps_api_src_picture --> p_packages_doom
  p_apps_api_src_picture --> p_apps_api_src_platform
  p_apps_api_src_platform --> p_packages_doom
  p_apps_api_src_platform --> p_packages_taste
  p_apps_api_src_usage --> p_apps_api_src_signals
  p_apps_api_src_usage --> p_apps_api_src_account
  p_apps_api_src_usage --> p_apps_api_src_platform
  p_apps_api_src_waitlist --> p_apps_api_src_account
  p_apps_api_src_waitlist --> p_apps_api_src_platform
  p_apps_api_src_waitlist --> p_apps_api_src_signals
  p_apps_web_src --> p_packages_doom
  p_apps_web_src --> p_apps_web_src_account
  p_apps_web_src --> p_apps_web_src_admin
  p_apps_web_src --> p_apps_web_src_aira
  p_apps_web_src --> p_apps_web_src_components
  p_apps_web_src --> p_apps_web_src_connect
  p_apps_web_src --> p_apps_web_src_copy
  p_apps_web_src --> p_apps_web_src_credits
  p_apps_web_src --> p_apps_web_src_deck_view
  p_apps_web_src --> p_apps_web_src_decks
  p_apps_web_src --> p_apps_web_src_design
  p_apps_web_src --> p_apps_web_src_editing
  p_apps_web_src --> p_apps_web_src_editor
  p_apps_web_src --> p_apps_web_src_export
  p_apps_web_src --> p_apps_web_src_lib
  p_apps_web_src --> p_apps_web_src_present
  p_apps_web_src --> p_apps_web_src_samples
  p_apps_web_src --> p_apps_web_src_settings
  p_apps_web_src --> p_apps_web_src_templates
  p_apps_web_src_account --> p_apps_web_src_components
  p_apps_web_src_account --> p_apps_web_src_copy
  p_apps_web_src_account --> p_apps_web_src_lib
  p_apps_web_src_admin --> p_apps_web_src_account
  p_apps_web_src_admin --> p_apps_web_src_components
  p_apps_web_src_admin --> p_apps_web_src_copy
  p_apps_web_src_admin --> p_apps_web_src_decks
  p_apps_web_src_admin --> p_apps_web_src_lib
  p_apps_web_src_aira --> p_packages_doom
  p_apps_web_src_aira --> p_apps_web_src_account
  p_apps_web_src_aira --> p_apps_web_src_aira_aira_stage
  p_apps_web_src_aira --> p_apps_web_src_components
  p_apps_web_src_aira --> p_apps_web_src_copy
  p_apps_web_src_aira --> p_apps_web_src_design
  p_apps_web_src_aira --> p_apps_web_src_editing
  p_apps_web_src_aira --> p_apps_web_src_lib
  p_apps_web_src_aira_aira_stage --> p_apps_web_src_motion
  p_apps_web_src_components --> p_apps_web_src_copy
  p_apps_web_src_components --> p_apps_web_src_lib
  p_apps_web_src_components --> p_apps_web_public
  p_apps_web_src_connect --> p_apps_web_src_components
  p_apps_web_src_connect --> p_apps_web_src_copy
  p_apps_web_src_connect --> p_apps_web_src_lib
  p_apps_web_src_connect --> p_apps_web_public
  p_apps_web_src_copy --> p_packages_doom
  p_apps_web_src_copy --> p_apps_web_src_lib
  p_apps_web_src_credits --> p_apps_web_src_account
  p_apps_web_src_credits --> p_apps_web_src_components
  p_apps_web_src_credits --> p_apps_web_src_copy
  p_apps_web_src_credits --> p_apps_web_src_editor
  p_apps_web_src_credits --> p_apps_web_src_lib
  p_apps_web_src_daydream --> p_packages_fonts
  p_apps_web_src_daydream --> p_apps_web_src_copy
  p_apps_web_src_deck_view --> p_packages_doom
  p_apps_web_src_deck_view --> p_apps_web_src_aira
  p_apps_web_src_deck_view --> p_apps_web_src_components
  p_apps_web_src_deck_view --> p_apps_web_src_copy
  p_apps_web_src_deck_view --> p_apps_web_src_editing
  p_apps_web_src_deck_view --> p_apps_web_src_editor
  p_apps_web_src_deck_view --> p_apps_web_src_lib
  p_apps_web_src_decks --> p_apps_web_src_account
  p_apps_web_src_decks --> p_apps_web_src_aira
  p_apps_web_src_decks --> p_apps_web_src_components
  p_apps_web_src_decks --> p_apps_web_src_copy
  p_apps_web_src_decks --> p_apps_web_src_decks_aira_show
  p_apps_web_src_decks --> p_apps_web_src_daydream
  p_apps_web_src_decks --> p_apps_web_src_lib
  p_apps_web_src_decks_aira_show --> p_apps_web_src_copy
  p_apps_web_src_decks_aira_show --> p_apps_web_src_motion
  p_apps_web_src_design --> p_packages_doom
  p_apps_web_src_design --> p_apps_web_src_components
  p_apps_web_src_design --> p_apps_web_src_copy
  p_apps_web_src_design --> p_apps_web_src_editing
  p_apps_web_src_design --> p_apps_web_src_lib
  p_apps_web_src_editing --> p_packages_doom
  p_apps_web_src_editing --> p_apps_web_src_components
  p_apps_web_src_editing --> p_apps_web_src_copy
  p_apps_web_src_editing --> p_apps_web_src_lib
  p_apps_web_src_editor --> p_packages_doom
  p_apps_web_src_editor --> p_apps_web_src_account
  p_apps_web_src_editor --> p_apps_web_src_aira
  p_apps_web_src_editor --> p_apps_web_src_components
  p_apps_web_src_editor --> p_apps_web_src_copy
  p_apps_web_src_editor --> p_apps_web_src_decks
  p_apps_web_src_editor --> p_apps_web_src_design
  p_apps_web_src_editor --> p_apps_web_src_editing
  p_apps_web_src_editor --> p_apps_web_src_export
  p_apps_web_src_editor --> p_apps_web_src_lib
  p_apps_web_src_editor --> p_apps_web_src_present
  p_apps_web_src_editor --> p_apps_web_src_samples
  p_apps_web_src_editor --> p_apps_web_src_editor_deck_session
  p_apps_web_src_editor --> p_apps_web_src_editor_canvas_gestures
  p_apps_web_src_editor --> p_apps_web_src_editor_text
  p_apps_web_src_editor --> p_apps_web_src_editor_design_panel
  p_apps_web_src_editor --> p_apps_web_src_editor_slide_list
  p_apps_web_src_editor --> p_apps_web_src_editor_viewer
  p_apps_web_src_editor --> p_apps_web_src_editor_guest
  p_apps_web_src_editor --> p_apps_web_src_editor_grid
  p_apps_web_src_editor --> p_apps_web_src_editor_shell
  p_apps_web_src_editor_canvas_gestures --> p_apps_web_src_copy
  p_apps_web_src_editor_canvas_gestures --> p_apps_web_src_design
  p_apps_web_src_editor_canvas_gestures --> p_apps_web_src_editing
  p_apps_web_src_editor_canvas_gestures --> p_apps_web_src_editor_deck_session
  p_apps_web_src_editor_canvas_gestures --> p_apps_web_src_lib
  p_apps_web_src_editor_deck_session --> p_apps_web_src_components
  p_apps_web_src_editor_deck_session --> p_apps_web_src_copy
  p_apps_web_src_editor_deck_session --> p_apps_web_src_decks
  p_apps_web_src_editor_deck_session --> p_apps_web_src_editing
  p_apps_web_src_editor_deck_session --> p_apps_web_src_lib
  p_apps_web_src_editor_design_panel --> p_apps_web_src_components
  p_apps_web_src_editor_design_panel --> p_apps_web_src_copy
  p_apps_web_src_editor_design_panel --> p_apps_web_src_design
  p_apps_web_src_editor_design_panel --> p_apps_web_src_editing
  p_apps_web_src_editor_design_panel --> p_apps_web_src_editor_canvas_gestures
  p_apps_web_src_editor_design_panel --> p_apps_web_src_editor_deck_session
  p_apps_web_src_editor_design_panel --> p_apps_web_src_editor_text
  p_apps_web_src_editor_design_panel --> p_apps_web_src_lib
  p_apps_web_src_editor_design_panel --> p_packages_doom
  p_apps_web_src_editor_grid --> p_apps_web_src_components
  p_apps_web_src_editor_grid --> p_apps_web_src_copy
  p_apps_web_src_editor_grid --> p_apps_web_src_editing
  p_apps_web_src_editor_grid --> p_apps_web_src_editor_canvas_gestures
  p_apps_web_src_editor_grid --> p_apps_web_src_editor_deck_session
  p_apps_web_src_editor_grid --> p_apps_web_src_editor_slide_list
  p_apps_web_src_editor_grid --> p_apps_web_src_lib
  p_apps_web_src_editor_guest --> p_apps_web_src_account
  p_apps_web_src_editor_guest --> p_apps_web_src_components
  p_apps_web_src_editor_guest --> p_apps_web_src_copy
  p_apps_web_src_editor_guest --> p_apps_web_src_editor_viewer
  p_apps_web_src_editor_guest --> p_apps_web_src_lib
  p_apps_web_src_editor_guest --> p_packages_doom
  p_apps_web_src_editor_shell --> p_apps_web_src_account
  p_apps_web_src_editor_shell --> p_apps_web_src_aira
  p_apps_web_src_editor_shell --> p_apps_web_src_components
  p_apps_web_src_editor_shell --> p_apps_web_src_copy
  p_apps_web_src_editor_shell --> p_apps_web_src_decks
  p_apps_web_src_editor_shell --> p_apps_web_src_design
  p_apps_web_src_editor_shell --> p_apps_web_src_editing
  p_apps_web_src_editor_shell --> p_apps_web_src_editor_canvas_gestures
  p_apps_web_src_editor_shell --> p_apps_web_src_editor_deck_session
  p_apps_web_src_editor_shell --> p_apps_web_src_editor_design_panel
  p_apps_web_src_editor_shell --> p_apps_web_src_editor_grid
  p_apps_web_src_editor_shell --> p_apps_web_src_editor_guest
  p_apps_web_src_editor_shell --> p_apps_web_src_editor_slide_list
  p_apps_web_src_editor_shell --> p_apps_web_src_editor_text
  p_apps_web_src_editor_shell --> p_apps_web_src_editor_viewer
  p_apps_web_src_editor_shell --> p_apps_web_src_export
  p_apps_web_src_editor_shell --> p_apps_web_src_lib
  p_apps_web_src_editor_shell --> p_apps_web_src_present
  p_apps_web_src_editor_shell --> p_apps_web_src_samples
  p_apps_web_src_editor_shell --> p_packages_doom
  p_apps_web_src_editor_slide_list --> p_apps_web_src_components
  p_apps_web_src_editor_slide_list --> p_apps_web_src_copy
  p_apps_web_src_editor_slide_list --> p_apps_web_src_editing
  p_apps_web_src_editor_slide_list --> p_apps_web_src_editor_deck_session
  p_apps_web_src_editor_slide_list --> p_apps_web_src_lib
  p_apps_web_src_editor_slide_list --> p_packages_doom
  p_apps_web_src_editor_text --> p_apps_web_src_editor_deck_session
  p_apps_web_src_editor_text --> p_apps_web_src_lib
  p_apps_web_src_editor_text --> p_packages_doom
  p_apps_web_src_editor_viewer --> p_apps_web_src_components
  p_apps_web_src_editor_viewer --> p_apps_web_src_copy
  p_apps_web_src_editor_viewer --> p_apps_web_src_editing
  p_apps_web_src_editor_viewer --> p_apps_web_src_editor_deck_session
  p_apps_web_src_editor_viewer --> p_apps_web_src_editor_slide_list
  p_apps_web_src_editor_viewer --> p_apps_web_src_lib
  p_apps_web_src_editor_viewer --> p_apps_web_src_present
  p_apps_web_src_editor_viewer --> p_packages_doom
  p_apps_web_src_export --> p_apps_web_src_components
  p_apps_web_src_export --> p_apps_web_src_copy
  p_apps_web_src_export --> p_apps_web_src_decks
  p_apps_web_src_export --> p_apps_web_src_editing
  p_apps_web_src_export --> p_apps_web_src_lib
  p_apps_web_src_export --> p_apps_web_src_samples
  p_apps_web_src_present --> p_packages_doom
  p_apps_web_src_present --> p_apps_web_src_components
  p_apps_web_src_present --> p_apps_web_src_copy
  p_apps_web_src_present --> p_apps_web_src_editing
  p_apps_web_src_present --> p_apps_web_src_lib
  p_apps_web_src_settings --> p_apps_web_src_account
  p_apps_web_src_settings --> p_apps_web_src_aira
  p_apps_web_src_settings --> p_apps_web_src_components
  p_apps_web_src_settings --> p_apps_web_src_copy
  p_apps_web_src_settings --> p_apps_web_src_credits
  p_apps_web_src_settings --> p_apps_web_src_decks
  p_apps_web_src_settings --> p_apps_web_src_lib
  p_apps_web_src_templates --> p_packages_doom
  p_apps_web_src_templates --> p_apps_web_src_account
  p_apps_web_src_templates --> p_apps_web_src_components
  p_apps_web_src_templates --> p_apps_web_src_copy
  p_apps_web_src_templates --> p_apps_web_src_decks
  p_apps_web_src_templates --> p_apps_web_src_lib
  p_apps_web_src_templates --> p_apps_web_src_samples
  p_packages_agent --> p_packages_doom
  p_packages_agent --> p_packages_taste
  p_packages_doom --> p_packages_doom_src_model
  p_packages_doom --> p_packages_doom_src_layout
  p_packages_doom --> p_packages_doom_src_findings
  p_packages_doom --> p_packages_doom_src_history
  p_packages_doom --> p_packages_doom_src_intents
  p_packages_doom --> p_packages_doom_src_media
  p_packages_doom --> p_packages_doom_src_redact
  p_packages_doom --> p_packages_doom_src_instances
  p_packages_doom --> p_packages_doom_src_paths
  p_packages_doom_src_findings --> p_packages_doom_src_layout
  p_packages_doom_src_findings --> p_packages_doom_src_model
  p_packages_doom_src_history --> p_packages_doom_src_layout
  p_packages_doom_src_history --> p_packages_doom_src_model
  p_packages_doom_src_instances --> p_packages_doom_src_model
  p_packages_doom_src_intents --> p_packages_doom_src_findings
  p_packages_doom_src_intents --> p_packages_doom_src_history
  p_packages_doom_src_intents --> p_packages_doom_src_layout
  p_packages_doom_src_intents --> p_packages_doom_src_model
  p_packages_doom_src_layout --> p_packages_doom_src_model
  p_packages_doom_src_media --> p_packages_doom_src_model
  p_packages_doom_src_paths --> p_packages_doom_src_layout
  p_packages_doom_src_paths --> p_packages_doom_src_model
  p_packages_doom_src_redact --> p_packages_doom_src_findings
  p_packages_doom_src_redact --> p_packages_doom_src_history
  p_packages_doom_src_redact --> p_packages_doom_src_layout
  p_packages_doom_src_redact --> p_packages_doom_src_model
  p_packages_live --> p_packages_doom
  p_packages_mcp --> p_packages_doom
  p_packages_mcp --> p_packages_agent
  p_packages_pdf --> p_packages_doom
  p_packages_pptx --> p_packages_doom
  p_packages_render --> p_packages_doom
  p_packages_taste --> p_packages_doom
  p_packages_taste --> p_packages_fonts
  p_packages_taste --> p_packages_taste_files
  p_packages_taste --> p_packages_taste_src_variables
  p_packages_taste --> p_packages_taste_src_tree
  p_packages_taste --> p_packages_taste_src_parts
  p_packages_taste --> p_packages_taste_src_families_kit
  p_packages_taste --> p_packages_taste_src_families_rows
  p_packages_taste --> p_packages_taste_src_families_models
  p_packages_taste --> p_packages_taste_src_families_charts
  p_packages_taste --> p_packages_taste_src_families_labels
  p_packages_taste --> p_packages_taste_src_families_pictures
  p_packages_taste --> p_packages_taste_src_families_tables
  p_packages_taste --> p_packages_taste_src_families_plots
  p_packages_taste --> p_packages_taste_src_families_maps
  p_packages_taste --> p_packages_taste_src_families_nature
  p_packages_taste --> p_packages_taste_src_families_time
  p_packages_taste --> p_packages_taste_src_families_graphs
  p_packages_taste --> p_packages_taste_src_families_zones
  p_packages_taste --> p_packages_taste_src_families_pipelines
  p_packages_taste --> p_packages_taste_src_families_services
  p_packages_taste --> p_packages_taste_src_families_flows
  p_packages_taste --> p_packages_taste_src_families_figures
  p_packages_taste --> p_packages_taste_src_families_ink
  p_packages_taste --> p_packages_taste_src_families_effects
  p_packages_taste --> p_packages_taste_src_families_face
  p_packages_taste --> p_packages_taste_src_families_elements
  p_packages_taste --> p_packages_taste_src_families_sound
  p_packages_taste --> p_packages_taste_src_families_manga
  p_packages_taste --> p_packages_taste_src_families_hair
  p_packages_taste --> p_packages_taste_src_families_city
  p_packages_taste --> p_packages_taste_src_families_props
  p_packages_taste --> p_packages_taste_src_families_shapes
  p_packages_taste --> p_packages_taste_src_families_cloth
  p_packages_taste --> p_packages_taste_src_families_lettering
  p_packages_taste --> p_packages_taste_src_families_window
  p_packages_taste --> p_packages_taste_src_families_backdrops
  p_packages_taste --> p_packages_taste_src_families_creatures
  p_packages_taste --> p_packages_taste_src_families_machines
  p_packages_taste --> p_packages_taste_src_families_peeps
  p_packages_taste_src_families_backdrops --> p_packages_doom
  p_packages_taste_src_families_backdrops --> p_packages_taste_src_tree
  p_packages_taste_src_families_backdrops --> p_packages_taste_src_families_nature
  p_packages_taste_src_families_backdrops --> p_packages_taste_src_families_shapes
  p_packages_taste_src_families_backdrops --> p_packages_taste_src_families_manga
  p_packages_taste_src_families_charts --> p_packages_taste_src_parts
  p_packages_taste_src_families_charts --> p_packages_taste_src_tree
  p_packages_taste_src_families_city --> p_packages_taste_src_families_shapes
  p_packages_taste_src_families_cloth --> p_packages_taste_src_families_shapes
  p_packages_taste_src_families_creatures --> p_packages_doom
  p_packages_taste_src_families_creatures --> p_packages_taste_src_families_shapes
  p_packages_taste_src_families_effects --> p_packages_taste_src_families_shapes
  p_packages_taste_src_families_elements --> p_packages_doom
  p_packages_taste_src_families_elements --> p_packages_taste_src_families_shapes
  p_packages_taste_src_families_face --> p_packages_taste_src_families_manga
  p_packages_taste_src_families_face --> p_packages_taste_src_families_shapes
  p_packages_taste_src_families_figures --> p_packages_doom
  p_packages_taste_src_families_figures --> p_packages_fonts
  p_packages_taste_src_families_figures --> p_packages_taste_files
  p_packages_taste_src_families_figures --> p_packages_taste_src_families_figures_solids
  p_packages_taste_src_families_figures --> p_packages_taste_src_tree
  p_packages_taste_src_families_figures --> p_packages_taste_src_families_packed
  p_packages_taste_src_families_figures_solids --> p_packages_taste_src_tree
  p_packages_taste_src_families_flows --> p_packages_taste_src_families_labels
  p_packages_taste_src_families_flows --> p_packages_taste_src_families_zones
  p_packages_taste_src_families_flows --> p_packages_taste_src_parts
  p_packages_taste_src_families_flows --> p_packages_taste_src_tree
  p_packages_taste_src_families_fx --> p_packages_doom
  p_packages_taste_src_families_fx --> p_packages_taste_src_tree
  p_packages_taste_src_families_graphs --> p_packages_taste_src_tree
  p_packages_taste_src_families_graphs --> p_packages_taste_src_parts
  p_packages_taste_src_families_hair --> p_packages_doom
  p_packages_taste_src_families_hair --> p_packages_taste_src_families_shapes
  p_packages_taste_src_families_ink --> p_packages_doom
  p_packages_taste_src_families_ink --> p_packages_taste_src_families_shapes
  p_packages_taste_src_families_kit --> p_packages_taste_src_parts
  p_packages_taste_src_families_kit --> p_packages_taste_src_tree
  p_packages_taste_src_families_kit --> p_packages_taste_src_variables
  p_packages_taste_src_families_labels --> p_packages_taste_src_parts
  p_packages_taste_src_families_labels --> p_packages_taste_src_tree
  p_packages_taste_src_families_lettering --> p_packages_taste_files
  p_packages_taste_src_families_lettering --> p_packages_taste_src_tree
  p_packages_taste_src_families_lettering --> p_packages_taste_src_variables
  p_packages_taste_src_families_machines --> p_packages_taste_src_families_shapes
  p_packages_taste_src_families_manga --> p_packages_taste_src_families_hair
  p_packages_taste_src_families_manga --> p_packages_doom
  p_packages_taste_src_families_manga --> p_packages_taste_files
  p_packages_taste_src_families_manga --> p_packages_taste_src_tree
  p_packages_taste_src_families_manga --> p_packages_taste_src_families_effects
  p_packages_taste_src_families_manga --> p_packages_taste_src_families_fx
  p_packages_taste_src_families_manga --> p_packages_taste_src_families_props
  p_packages_taste_src_families_manga --> p_packages_taste_src_families_shapes
  p_packages_taste_src_families_manga --> p_packages_taste_src_variables
  p_packages_taste_src_families_maps --> p_packages_taste_src_families_charts
  p_packages_taste_src_families_maps --> p_packages_taste_src_parts
  p_packages_taste_src_families_maps --> p_packages_taste_src_tree
  p_packages_taste_src_families_models --> p_packages_taste_src_tree
  p_packages_taste_src_families_models --> p_packages_taste_src_families_packed
  p_packages_taste_src_families_nature --> p_packages_doom
  p_packages_taste_src_families_nature --> p_packages_taste_src_families_shapes
  p_packages_taste_src_families_packed --> p_packages_taste_src_tree
  p_packages_taste_src_families_peeps --> p_packages_taste_src_tree
  p_packages_taste_src_families_peeps --> p_packages_taste_src_parts
  p_packages_taste_src_families_pipelines --> p_packages_taste_src_families_labels
  p_packages_taste_src_families_pipelines --> p_packages_taste_src_families_zones
  p_packages_taste_src_families_pipelines --> p_packages_taste_src_parts
  p_packages_taste_src_families_pipelines --> p_packages_taste_src_tree
  p_packages_taste_src_families_pipelines --> p_packages_taste_src_variables
  p_packages_taste_src_families_plots --> p_packages_taste_src_families_charts
  p_packages_taste_src_families_plots --> p_packages_taste_src_parts
  p_packages_taste_src_families_plots --> p_packages_taste_src_tree
  p_packages_taste_src_families_props --> p_packages_taste_src_families_shapes
  p_packages_taste_src_families_rows --> p_packages_taste_src_families_flows
  p_packages_taste_src_families_rows --> p_packages_taste_src_families_labels
  p_packages_taste_src_families_rows --> p_packages_taste_src_families_pipelines
  p_packages_taste_src_families_rows --> p_packages_taste_src_families_zones
  p_packages_taste_src_families_rows --> p_packages_taste_src_parts
  p_packages_taste_src_families_rows --> p_packages_taste_src_tree
  p_packages_taste_src_families_services --> p_packages_taste_src_families_zones
  p_packages_taste_src_families_services --> p_packages_taste_src_parts
  p_packages_taste_src_families_services --> p_packages_taste_src_tree
  p_packages_taste_src_families_shapes --> p_packages_doom
  p_packages_taste_src_families_shapes --> p_packages_taste_src_tree
  p_packages_taste_src_families_sound --> p_packages_taste_src_tree
  p_packages_taste_src_families_tables --> p_packages_taste_src_families_charts
  p_packages_taste_src_families_tables --> p_packages_taste_src_families_kit
  p_packages_taste_src_families_tables --> p_packages_taste_src_parts
  p_packages_taste_src_families_tables --> p_packages_taste_src_tree
  p_packages_taste_src_families_time --> p_packages_taste_src_parts
  p_packages_taste_src_families_time --> p_packages_taste_src_tree
  p_packages_taste_src_families_window --> p_packages_taste_src_tree
  p_packages_taste_src_families_zones --> p_packages_taste_src_families_labels
  p_packages_taste_src_families_zones --> p_packages_taste_src_parts
  p_packages_taste_src_families_zones --> p_packages_taste_src_tree
  p_packages_taste_src_families_zones --> p_packages_taste_src_variables
  p_packages_taste_src_parts --> p_packages_taste_src_tree
  p_packages_taste_src_parts --> p_packages_taste_src_variables
  p_packages_taste_src_tree --> p_packages_taste_files
  p_packages_taste_src_variables --> p_packages_taste_files
  p_packages_taste_src_variables --> p_packages_taste_src_variables_formats
  p_packages_taste_src_variables_formats --> p_packages_taste_files
```

| Pack | Layer | Public | Dependencies | Tables | Visible to |
| --- | --- | --- | --- | --- | --- |
| `.` | none | none | none | none | every pack |
| `.agents` | none | none | none | none | every pack |
| `.claude` | none | none | none | none | every pack |
| `.github` | none | none | none | none | every pack |
| `apps/api` | none | none | none | none | every pack |
| `apps/api/src` | app | none | apps/api/src/signals, packages/doom, apps/api/src/account, apps/api/src/admin, apps/api/src/aira, apps/api/src/doom, apps/api/src/mcp, apps/api/src/oauth, apps/api/src/platform, apps/api/src/picture, apps/api/src/usage, apps/api/src/waitlist, packages/agent, packages/taste | none | every pack |
| `apps/api/src/account` | feature | runtime: apps/api/src/account/account-counts.ts, apps/api/src/account/feedback.ts, apps/api/src/account/feedback-desk.ts, apps/api/src/account/linear-feedback.ts, apps/api/src/account/account-route.ts, apps/api/src/account/account.ts, apps/api/src/account/admit.ts, apps/api/src/account/caller-log.ts, apps/api/src/account/session-cookie.ts, apps/api/src/account/intercom-token.ts, apps/api/src/account/sign-in-source.ts; testing: apps/api/src/account/testing/read-sign-in-mail.ts | apps/api/src/doom, apps/api/src/oauth, apps/api/src/platform, apps/api/src/signals | session.feedback, session.feedback_change, session.account, session.access, session.code, session.sent, session.caller_log | every pack |
| `apps/api/src/admin` | feature | admin-data.ts, admin-route.ts, admin-credits.ts | apps/api/src/aira, apps/api/src/doom, apps/api/src/oauth, apps/api/src/usage, apps/api/src/account, apps/api/src/platform, apps/api/src/signals | none | every pack |
| `apps/api/src/aira` | feature | aira-counts.ts, aira-closing.ts, aira-limits.ts, aira-route.ts, aira-systems.ts, aira-usage-route.ts, aira.ts, anthropic-transport.ts, template-redaction.ts | apps/api/src/signals, packages/agent, apps/api/src/account, apps/api/src/doom, apps/api/src/platform, apps/api/src/usage | session.aira_turn, session.aira_ask | every pack |
| `apps/api/src/doom` | feature | deck-counts.ts, agent-host.ts, agent-reach.ts, brand-logo.ts, deck-cache.ts, deck-followers.ts, deck-list.ts, deck-pages.ts, deck-screenshots.ts, doom-deck.ts, doom-route.ts, doom-start.ts, doom-write.ts, edit-by.ts, history-backlog.ts, history-trim.ts, idle-runs.ts, image-upload.ts, logo-route.ts, media.ts, older-clients.ts, original.ts, present-route.ts, redact-template.ts, share-mail.ts, share-route.ts, space-counts.ts, spend-once.ts, streamed-json.ts, streamed-open.ts, templates.ts | apps/api/src/signals, packages/doom, packages/agent, apps/api/src/platform, apps/api/src/picture, apps/api/src/oauth | deck.deck_share, deck.doom, deck.doom_agent_read, deck.doom_edit, deck.doom_node, deck.image_upload, deck.invite_mail, deck.logo_file, deck.logo_find, deck.media, deck.original_delete, deck.template, deck.template_media, deck.template_share | every pack |
| `apps/api/src/mcp` | feature | mcp.ts | packages/agent, packages/mcp | none | every pack |
| `apps/api/src/oauth` | feature | runtime: apps/api/src/oauth/agent-key.ts, apps/api/src/oauth/grant-counts.ts, apps/api/src/oauth/cimd.ts, apps/api/src/oauth/clients.ts, apps/api/src/oauth/consent.ts, apps/api/src/oauth/discovery.ts, apps/api/src/oauth/grants.ts, apps/api/src/oauth/tokens.ts; testing: apps/api/src/oauth/testing/gemini-registration.ts, apps/api/src/oauth/testing/served-documents.ts | apps/api/src/signals, apps/api/src/platform | session.oauth_client, session.oauth_grant, session.oauth_token | every pack |
| `apps/api/src/picture` | feature | server-pictures.ts | packages/doom, apps/api/src/platform | none | every pack |
| `apps/api/src/platform` | platform | runtime: apps/api/src/platform/account-limits.ts, apps/api/src/platform/answer.ts, apps/api/src/platform/bake-measure.ts, apps/api/src/platform/data-image.ts, apps/api/src/platform/fair-queue.ts, apps/api/src/platform/json-route.ts, apps/api/src/platform/font-metrics.ts, apps/api/src/platform/font-route.ts, apps/api/src/platform/font-source.ts, apps/api/src/platform/forward-secret.ts, apps/api/src/platform/image-fetch.ts, apps/api/src/platform/web-address.ts, apps/api/src/platform/listen.ts, apps/api/src/platform/logo-dev.ts, apps/api/src/platform/logo-set.ts, apps/api/src/platform/pexels.ts, apps/api/src/platform/folder-original-store.ts, apps/api/src/platform/local-original-store.ts, apps/api/src/platform/mail.ts, apps/api/src/platform/mail-limit.ts, apps/api/src/platform/original-store.ts, apps/api/src/platform/picture-ink.ts, apps/api/src/platform/pinned-net.ts, apps/api/src/platform/pool.ts, apps/api/src/platform/provision.ts, apps/api/src/platform/r2-original-store.ts, apps/api/src/platform/resource.ts, apps/api/src/platform/schema.ts, apps/api/src/platform/site-icons.ts, apps/api/src/platform/svg-draw.ts, apps/api/src/platform/secrets.ts, apps/api/src/platform/self-host-environment.ts, apps/api/src/platform/start-origins.ts, apps/api/src/platform/settings-table.ts, apps/api/src/platform/start-settings.ts; testing: apps/api/src/platform/testing/migrations.ts, apps/api/src/platform/testing/painted-sweep.ts | packages/doom, packages/taste | none | every pack |
| `apps/api/src/signals` | shared | sentry.ts, signals.ts, thread-watch.ts, truth-tally.ts | none | none | every pack |
| `apps/api/src/usage` | feature | usage-counts.ts, aira-ledger.ts, credits-route.ts, credits.ts, credit-grants.ts, mailbox.ts | apps/api/src/signals, apps/api/src/account, apps/api/src/platform | session.aira_ledger, session.aira_spend, session.credits, session.credit_history | every pack |
| `apps/api/src/waitlist` | feature | runtime: apps/api/src/waitlist/waitlist.ts, apps/api/src/waitlist/waitlist-routes.ts | apps/api/src/account, apps/api/src/platform, apps/api/src/signals | session.waitlist, session.waitlist_ask | every pack |
| `apps/site` | none | none | none | none | every pack |
| `apps/web` | none | none | none | none | every pack |
| `apps/web/public` | none | favicon-art.svg, _headers | none | none | every pack |
| `apps/web/src` | app | none | packages/doom, apps/web/src/account, apps/web/src/admin, apps/web/src/aira, apps/web/src/components, apps/web/src/connect, apps/web/src/copy, apps/web/src/credits, apps/web/src/deck-view, apps/web/src/decks, apps/web/src/design, apps/web/src/editing, apps/web/src/editor, apps/web/src/export, apps/web/src/lib, apps/web/src/present, apps/web/src/samples, apps/web/src/settings, apps/web/src/templates | none | every pack |
| `apps/web/src/account` | shared | account-load.ts, account-name-page.tsx, account-profile.tsx, feedback-dialog.tsx, feedback-screens.tsx, messenger.ts, messenger-route.ts, name-form.tsx, sentry-person.ts, settings-paths.ts, sign-in-address.ts, sign-out.ts, use-messenger.ts | apps/web/src/components, apps/web/src/copy, apps/web/src/lib | none | every pack |
| `apps/web/src/admin` | feature | admin-page.tsx, admin-screens.tsx | apps/web/src/account, apps/web/src/components, apps/web/src/copy, apps/web/src/decks, apps/web/src/lib | none | every pack |
| `apps/web/src/aira` | feature | aira-deck-panel.tsx, aira-loop.ts, aira-start.ts, aira-target.ts, aira-undo.ts, aira-usage.ts, layer-label.ts, usage-load.ts | packages/doom, apps/web/src/account, apps/web/src/aira/aira-stage, apps/web/src/components, apps/web/src/copy, apps/web/src/design, apps/web/src/editing, apps/web/src/lib | none | every pack |
| `apps/web/src/aira/aira-stage` | feature | aira-stage.tsx, scene.ts | apps/web/src/motion | none | every pack; folder private |
| `apps/web/src/components` | platform | ai-elements/chain-of-thought.tsx, ai-elements/conversation-follow.ts, ai-elements/conversation.tsx, ai-elements/message.tsx, ai-elements/prompt-input.tsx, ui/action-pill.tsx, ui/airdesign-mark.tsx, ui/announcer.tsx, ui/button.tsx, ui/card.tsx, ui/copy-icon-swap.tsx, ui/collapsible.tsx, ui/context-menu.tsx, ui/dialog.tsx, ui/dropdown-menu.tsx, ui/editor-icons.tsx, ui/gemini-art.svg, ui/input.tsx, ui/line-icons.tsx, ui/page-notice.tsx, ui/popover.tsx, ui/select.tsx, ui/shadows.ts, ui/skeleton.tsx, ui/sonner.tsx, ui/status-pill.tsx, ui/switch.tsx, ui/toast.tsx, ui/editor-menu.tsx | apps/web/src/copy, apps/web/src/lib, apps/web/public | none | every pack |
| `apps/web/src/connect` | feature | connect-screens.tsx, oauth-authorize.tsx, oauth-consent-path.ts | apps/web/src/components, apps/web/src/copy, apps/web/src/lib, apps/web/public | none | every pack |
| `apps/web/src/copy` | platform | admin-copy.ts, admin-feedback-copy.ts, admin-health-copy.ts, account-copy.ts, agent-runs-copy.ts, aira-copy.ts, border-copy.ts, box-copy.ts, color-copy.ts, color-name-copy.ts, connect-agent-copy.ts, connect-agent-lines.ts, connect-copy.ts, credits-copy.ts, daydream-copy.ts, daydream-dreams-copy.ts, daydream-figure-copy.ts, deck-time-copy.ts, deck-view-copy.ts, design-copy.ts, editor-copy.ts, export-copy.ts, feedback-copy.ts, fill-copy.ts, format-copy.ts, geometry-copy.ts, home-copy.ts, link-copy.ts, messenger-copy.ts, notes-copy.ts, option-copy.ts, page-load-copy.ts, picture-copy.ts, present-copy.ts, product-copy.ts, selection-colors-copy.ts, settings-copy.ts, shape-copy.ts, shared-deck-copy.ts, shortcut-copy.ts, slide-list-copy.ts, slide-notes-copy.ts, slide-view-copy.ts, story-ideas-copy.ts, template-copy.ts, text-copy.ts, undo-copy.ts, usage-copy.ts | packages/doom, apps/web/src/lib | none | every pack |
| `apps/web/src/credits` | feature | credits-cards.tsx, credits-screens.tsx, use-credits.ts | apps/web/src/account, apps/web/src/components, apps/web/src/copy, apps/web/src/editor, apps/web/src/lib | none | every pack |
| `apps/web/src/daydream` | feature | daydream.tsx | packages/fonts, apps/web/src/copy | none | every pack |
| `apps/web/src/deck-view` | feature | chat-deck-view.tsx, deck-view.tsx, mobile-deck-view.tsx | packages/doom, apps/web/src/aira, apps/web/src/components, apps/web/src/copy, apps/web/src/editing, apps/web/src/editor, apps/web/src/lib | none | every pack |
| `apps/web/src/decks` | feature | agent-logos.ts, agent-mark.tsx, aira-page.tsx, connect-agent.tsx, connected-agent.ts, danger-dialog.tsx, deck-glyph.tsx, deck-request.ts, deck-template.ts, decks-screens.tsx, decks-shell.tsx, delete-account.tsx, discard-opening.ts, home.tsx, not-found-page.tsx, shell-account.ts | apps/web/src/account, apps/web/src/aira, apps/web/src/components, apps/web/src/copy, apps/web/src/decks/aira-show, apps/web/src/daydream, apps/web/src/lib | none | every pack |
| `apps/web/src/decks/aira-show` | feature | play.ts | apps/web/src/copy, apps/web/src/motion | none | every pack; folder private |
| `apps/web/src/design` | shared | color-choices.ts, color-names.ts, color-picker.tsx, control-desc.ts, control-views.ts, controls/choice.tsx, controls/color.tsx, controls/number.tsx, controls/union.tsx, design-shown.ts, layer-kind.ts, panel-arrangement.ts, panel-folds.ts, panel-order.ts, panel.ts, preset-icons.ts, shape-grid.tsx, served-faces.ts, shape-marks.tsx | packages/doom, apps/web/src/components, apps/web/src/copy, apps/web/src/editing, apps/web/src/lib | none | every pack |
| `apps/web/src/editing` | shared | agent-arrivals.ts, canvas-zoom.ts, figure-draws.ts, figure-turn.ts, grid-camera.ts, grid-layout.ts, hit-test.ts, painted-picture.ts, save-shown.ts, picture-file.ts, picture-width.ts, slide-capture.ts, slide-geometry.ts, slide-layout.ts, slide-screenshot-report.ts, slide-screenshots.ts, stored-meshes.ts, trace-spark.ts, use-asset-urls.ts, use-editing-now.ts, use-slide-screenshots.ts | packages/doom, apps/web/src/components, apps/web/src/copy, apps/web/src/lib | none | every pack |
| `apps/web/src/editor` | feature | editor.tsx, editor-sample.tsx, editor-screens.tsx, guest-page.tsx, present-page.tsx, shared-deck-screens.tsx, template-mode-screens.tsx | packages/doom, apps/web/src/account, apps/web/src/aira, apps/web/src/components, apps/web/src/copy, apps/web/src/decks, apps/web/src/design, apps/web/src/editing, apps/web/src/export, apps/web/src/lib, apps/web/src/present, apps/web/src/samples, apps/web/src/editor/deck-session, apps/web/src/editor/canvas-gestures, apps/web/src/editor/text, apps/web/src/editor/design-panel, apps/web/src/editor/slide-list, apps/web/src/editor/viewer, apps/web/src/editor/guest, apps/web/src/editor/grid, apps/web/src/editor/shell | none | every pack |
| `apps/web/src/editor/canvas-gestures` | feature | index.ts | apps/web/src/copy, apps/web/src/design, apps/web/src/editing, apps/web/src/editor/deck-session, apps/web/src/lib | none | every pack; folder private |
| `apps/web/src/editor/deck-session` | feature | index.ts | apps/web/src/components, apps/web/src/copy, apps/web/src/decks, apps/web/src/editing, apps/web/src/lib | none | every pack; folder private |
| `apps/web/src/editor/design-panel` | feature | index.ts | apps/web/src/components, apps/web/src/copy, apps/web/src/design, apps/web/src/editing, apps/web/src/editor/canvas-gestures, apps/web/src/editor/deck-session, apps/web/src/editor/text, apps/web/src/lib, packages/doom | none | every pack; folder private |
| `apps/web/src/editor/grid` | feature | index.ts | apps/web/src/components, apps/web/src/copy, apps/web/src/editing, apps/web/src/editor/canvas-gestures, apps/web/src/editor/deck-session, apps/web/src/editor/slide-list, apps/web/src/lib | none | every pack; folder private |
| `apps/web/src/editor/guest` | feature | index.ts | apps/web/src/account, apps/web/src/components, apps/web/src/copy, apps/web/src/editor/viewer, apps/web/src/lib, packages/doom | none | every pack; folder private |
| `apps/web/src/editor/shell` | feature | index.ts | apps/web/src/account, apps/web/src/aira, apps/web/src/components, apps/web/src/copy, apps/web/src/decks, apps/web/src/design, apps/web/src/editing, apps/web/src/editor/canvas-gestures, apps/web/src/editor/deck-session, apps/web/src/editor/design-panel, apps/web/src/editor/grid, apps/web/src/editor/guest, apps/web/src/editor/slide-list, apps/web/src/editor/text, apps/web/src/editor/viewer, apps/web/src/export, apps/web/src/lib, apps/web/src/present, apps/web/src/samples, packages/doom | none | every pack; folder private |
| `apps/web/src/editor/slide-list` | feature | index.ts | apps/web/src/components, apps/web/src/copy, apps/web/src/editing, apps/web/src/editor/deck-session, apps/web/src/lib, packages/doom | none | every pack; folder private |
| `apps/web/src/editor/text` | feature | index.ts | apps/web/src/editor/deck-session, apps/web/src/lib, packages/doom | none | every pack; folder private |
| `apps/web/src/editor/viewer` | feature | index.ts | apps/web/src/components, apps/web/src/copy, apps/web/src/editing, apps/web/src/editor/deck-session, apps/web/src/editor/slide-list, apps/web/src/lib, apps/web/src/present, packages/doom | none | every pack; folder private |
| `apps/web/src/export` | feature | export-control.tsx, export-flow.ts, export-routes.ts, share-dialog.tsx, share-samples.ts, share-state.ts, use-share.ts | apps/web/src/components, apps/web/src/copy, apps/web/src/decks, apps/web/src/editing, apps/web/src/lib, apps/web/src/samples | none | every pack |
| `apps/web/src/lib` | platform | build-settings.ts, class-names.ts, composing.ts, deck-links.ts, doom-slice.ts, first-request.ts, fields-of.ts, gestures.ts, newer-build.ts, open-product.ts, page-load.ts, page-mark.ts, quiet-focus.ts, screen-layout.ts, slide-numbering.ts, slide-address.ts, testing/opened-as.ts | none | none | every pack |
| `apps/web/src/motion` | platform | motion.ts | none | none | every pack |
| `apps/web/src/present` | feature | morph-pairs.ts, present-button.tsx, present-keys.ts, present-layer.tsx, present-screens.tsx, slide-arrival.ts, use-present.ts | packages/doom, apps/web/src/components, apps/web/src/copy, apps/web/src/editing, apps/web/src/lib | none | every pack |
| `apps/web/src/samples` | feature | sample-screens.tsx, sample-slides.ts | none | none | every pack |
| `apps/web/src/settings` | feature | account-page.tsx, agents-page.tsx, settings-screens.tsx, usage-page.tsx | apps/web/src/account, apps/web/src/aira, apps/web/src/components, apps/web/src/copy, apps/web/src/credits, apps/web/src/decks, apps/web/src/lib | none | every pack |
| `apps/web/src/templates` | feature | community-page.tsx, creator-profile-page.tsx, template-preview-page.tsx, template-routes.ts, templates-screens.tsx | packages/doom, apps/web/src/account, apps/web/src/components, apps/web/src/copy, apps/web/src/decks, apps/web/src/lib, apps/web/src/samples | none | every pack |
| `docs` | none | none | none | none | every pack |
| `packages/agent` | service | runtime: packages/agent/src/index.ts; testing: packages/agent/src/testing/evals.ts | packages/doom, packages/taste | none | every pack |
| `packages/catalog` | model | src/index.ts, src/export-file.ts, src/icon-names.ts, src/icon-search.ts, src/product-nouns.ts, src/testing/icon-corpus.ts, src/undo-copy.ts | none | none | every pack |
| `packages/doom` | core | runtime: packages/doom/src/index.ts; testing: packages/doom/src/testing/index.ts | packages/doom/src/model, packages/doom/src/layout, packages/doom/src/findings, packages/doom/src/history, packages/doom/src/intents, packages/doom/src/media, packages/doom/src/redact, packages/doom/src/instances, packages/doom/src/paths | none | every pack |
| `packages/doom/src/findings` | none | index.ts | packages/doom/src/layout, packages/doom/src/model | none | every pack; folder private |
| `packages/doom/src/history` | none | index.ts | packages/doom/src/layout, packages/doom/src/model | none | every pack; folder private |
| `packages/doom/src/instances` | none | index.ts | packages/doom/src/model | none | every pack; folder private |
| `packages/doom/src/intents` | none | index.ts | packages/doom/src/findings, packages/doom/src/history, packages/doom/src/layout, packages/doom/src/model | none | every pack; folder private |
| `packages/doom/src/layout` | none | index.ts | packages/doom/src/model | none | every pack; folder private |
| `packages/doom/src/media` | none | index.ts | packages/doom/src/model | none | every pack; folder private |
| `packages/doom/src/model` | none | index.ts | none | none | every pack; folder private |
| `packages/doom/src/paths` | none | index.ts | packages/doom/src/layout, packages/doom/src/model | none | every pack; folder private |
| `packages/doom/src/redact` | none | index.ts | packages/doom/src/findings, packages/doom/src/history, packages/doom/src/layout, packages/doom/src/model | none | every pack; folder private |
| `packages/fonts` | core | src/index.ts | none | none | every pack |
| `packages/live` | service | src/index.ts | packages/doom | none | every pack |
| `packages/mcp` | service | runtime: packages/mcp/src/index.ts | packages/doom, packages/agent | none | every pack |
| `packages/oauth` | core | src/index.ts | none | none | every pack |
| `packages/pdf` | model | src/index.ts | packages/doom | none | every pack |
| `packages/pptx` | model | src/index.ts | packages/doom | none | every pack |
| `packages/render` | model | runtime: packages/render/src/index.ts, packages/render/src/icon-nodes.ts, packages/render/src/icon-svg.ts | packages/doom | none | every pack |
| `packages/taste` | model | runtime: packages/taste/src/index.ts; browser: packages/taste/src/browser.ts; testing: packages/taste/src/testing/index.ts | packages/doom, packages/fonts, packages/taste/files, packages/taste/src/variables, packages/taste/src/tree, packages/taste/src/parts, packages/taste/src/families/kit, packages/taste/src/families/rows, packages/taste/src/families/models, packages/taste/src/families/charts, packages/taste/src/families/labels, packages/taste/src/families/pictures, packages/taste/src/families/tables, packages/taste/src/families/plots, packages/taste/src/families/maps, packages/taste/src/families/nature, packages/taste/src/families/time, packages/taste/src/families/graphs, packages/taste/src/families/zones, packages/taste/src/families/pipelines, packages/taste/src/families/services, packages/taste/src/families/flows, packages/taste/src/families/figures, packages/taste/src/families/ink, packages/taste/src/families/effects, packages/taste/src/families/face, packages/taste/src/families/elements, packages/taste/src/families/sound, packages/taste/src/families/manga, packages/taste/src/families/hair, packages/taste/src/families/city, packages/taste/src/families/props, packages/taste/src/families/shapes, packages/taste/src/families/cloth, packages/taste/src/families/lettering, packages/taste/src/families/window, packages/taste/src/families/backdrops, packages/taste/src/families/creatures, packages/taste/src/families/machines, packages/taste/src/families/peeps | none | every pack |
| `packages/taste/files` | none | none | none | none | every pack |
| `packages/taste/src/families/backdrops` | none | index.ts | packages/doom, packages/taste/src/tree, packages/taste/src/families/nature, packages/taste/src/families/shapes, packages/taste/src/families/manga | none | ; folder private |
| `packages/taste/src/families/charts` | none | index.ts | packages/taste/src/parts, packages/taste/src/tree | none | packages/taste/src/families/labels, packages/taste/src/families/pictures, packages/taste/src/families/tables, packages/taste/src/families/plots, packages/taste/src/families/maps, packages/taste/src/families/time, packages/taste/src/families/graphs, packages/taste/src/families/zones, packages/taste/src/families/pipelines, packages/taste/src/families/services, packages/taste/src/families/flows, packages/taste/src/families/rows; folder private |
| `packages/taste/src/families/city` | none | index.ts | packages/taste/src/families/shapes | none | ; folder private |
| `packages/taste/src/families/cloth` | none | index.ts | packages/taste/src/families/shapes | none | ; folder private |
| `packages/taste/src/families/creatures` | none | index.ts | packages/doom, packages/taste/src/families/shapes | none | ; folder private |
| `packages/taste/src/families/effects` | none | index.ts | packages/taste/src/families/shapes | none | packages/taste/src/families/manga; folder private |
| `packages/taste/src/families/elements` | none | index.ts | packages/doom, packages/taste/src/families/shapes | none | ; folder private |
| `packages/taste/src/families/face` | none | index.ts | packages/taste/src/families/manga, packages/taste/src/families/shapes | none | ; folder private |
| `packages/taste/src/families/figures` | none | index.ts | packages/doom, packages/fonts, packages/taste/files, packages/taste/src/families/figures/solids, packages/taste/src/tree, packages/taste/src/families/packed | none | ; folder private |
| `packages/taste/src/families/figures/solids` | none | index.ts | packages/taste/src/tree | none | packages/taste/src/families/figures; folder private |
| `packages/taste/src/families/flows` | none | index.ts | packages/taste/src/families/labels, packages/taste/src/families/zones, packages/taste/src/parts, packages/taste/src/tree | none | packages/taste/src/families/rows; folder private |
| `packages/taste/src/families/fx` | none | index.ts | packages/doom, packages/taste/src/tree | none | packages/taste/src/families/manga; folder private |
| `packages/taste/src/families/graphs` | none | index.ts | packages/taste/src/tree, packages/taste/src/parts | none | packages/taste/src/families/zones, packages/taste/src/families/pipelines, packages/taste/src/families/services, packages/taste/src/families/flows, packages/taste/src/families/rows; folder private |
| `packages/taste/src/families/hair` | none | index.ts, art.ts | packages/doom, packages/taste/src/families/shapes | none | packages/taste/src/families/manga; folder private |
| `packages/taste/src/families/ink` | none | index.ts | packages/doom, packages/taste/src/families/shapes | none | ; folder private |
| `packages/taste/src/families/kit` | none | runtime: packages/taste/src/families/kit/index.ts; testing: packages/taste/src/families/kit/testing.ts | packages/taste/src/parts, packages/taste/src/tree, packages/taste/src/variables | none | packages/taste/src/families/charts, packages/taste/src/families/labels, packages/taste/src/families/pictures, packages/taste/src/families/tables, packages/taste/src/families/plots, packages/taste/src/families/maps, packages/taste/src/families/time, packages/taste/src/families/graphs, packages/taste/src/families/zones, packages/taste/src/families/pipelines, packages/taste/src/families/services, packages/taste/src/families/flows, packages/taste/src/families/rows; folder private |
| `packages/taste/src/families/labels` | none | index.ts | packages/taste/src/parts, packages/taste/src/tree | none | packages/taste/src/families/pictures, packages/taste/src/families/tables, packages/taste/src/families/plots, packages/taste/src/families/maps, packages/taste/src/families/time, packages/taste/src/families/graphs, packages/taste/src/families/zones, packages/taste/src/families/pipelines, packages/taste/src/families/services, packages/taste/src/families/flows, packages/taste/src/families/rows; folder private |
| `packages/taste/src/families/lettering` | none | index.ts | packages/taste/files, packages/taste/src/tree, packages/taste/src/variables | none | ; folder private |
| `packages/taste/src/families/machines` | none | index.ts | packages/taste/src/families/shapes | none | ; folder private |
| `packages/taste/src/families/manga` | none | index.ts | packages/taste/src/families/hair, packages/doom, packages/taste/files, packages/taste/src/tree, packages/taste/src/families/effects, packages/taste/src/families/fx, packages/taste/src/families/props, packages/taste/src/families/shapes, packages/taste/src/variables | none | packages/taste/src/families/backdrops, packages/taste/src/families/face; folder private |
| `packages/taste/src/families/maps` | none | index.ts | packages/taste/src/families/charts, packages/taste/src/parts, packages/taste/src/tree | none | packages/taste/src/families/time, packages/taste/src/families/graphs, packages/taste/src/families/zones, packages/taste/src/families/pipelines, packages/taste/src/families/services, packages/taste/src/families/flows, packages/taste/src/families/rows; folder private |
| `packages/taste/src/families/models` | none | index.ts | packages/taste/src/tree, packages/taste/src/families/packed | none | ; folder private |
| `packages/taste/src/families/nature` | none | index.ts | packages/doom, packages/taste/src/families/shapes | none | packages/taste/src/families/backdrops; folder private |
| `packages/taste/src/families/packed` | none | index.ts | packages/taste/src/tree | none | packages/taste/src/families/figures, packages/taste/src/families/models; folder private |
| `packages/taste/src/families/peeps` | none | index.ts | packages/taste/src/tree, packages/taste/src/parts | none | ; folder private |
| `packages/taste/src/families/pictures` | none | index.ts | none | none | packages/taste/src/families/tables, packages/taste/src/families/plots, packages/taste/src/families/maps, packages/taste/src/families/time, packages/taste/src/families/graphs, packages/taste/src/families/zones, packages/taste/src/families/pipelines, packages/taste/src/families/services, packages/taste/src/families/flows, packages/taste/src/families/rows; folder private |
| `packages/taste/src/families/pipelines` | none | index.ts | packages/taste/src/families/labels, packages/taste/src/families/zones, packages/taste/src/parts, packages/taste/src/tree, packages/taste/src/variables | none | packages/taste/src/families/services, packages/taste/src/families/flows, packages/taste/src/families/rows; folder private |
| `packages/taste/src/families/plots` | none | index.ts | packages/taste/src/families/charts, packages/taste/src/parts, packages/taste/src/tree | none | packages/taste/src/families/maps, packages/taste/src/families/time, packages/taste/src/families/graphs, packages/taste/src/families/zones, packages/taste/src/families/pipelines, packages/taste/src/families/services, packages/taste/src/families/flows, packages/taste/src/families/rows; folder private |
| `packages/taste/src/families/props` | none | index.ts | packages/taste/src/families/shapes | none | packages/taste/src/families/manga; folder private |
| `packages/taste/src/families/rows` | none | runtime: packages/taste/src/families/rows/index.ts | packages/taste/src/families/flows, packages/taste/src/families/labels, packages/taste/src/families/pipelines, packages/taste/src/families/zones, packages/taste/src/parts, packages/taste/src/tree | none | ; folder private |
| `packages/taste/src/families/services` | none | index.ts | packages/taste/src/families/zones, packages/taste/src/parts, packages/taste/src/tree | none | packages/taste/src/families/flows, packages/taste/src/families/rows; folder private |
| `packages/taste/src/families/shapes` | none | index.ts | packages/doom, packages/taste/src/tree | none | every pack; folder private |
| `packages/taste/src/families/sound` | none | index.ts | packages/taste/src/tree | none | ; folder private |
| `packages/taste/src/families/tables` | none | index.ts | packages/taste/src/families/charts, packages/taste/src/families/kit, packages/taste/src/parts, packages/taste/src/tree | none | packages/taste/src/families/plots, packages/taste/src/families/maps, packages/taste/src/families/time, packages/taste/src/families/graphs, packages/taste/src/families/zones, packages/taste/src/families/pipelines, packages/taste/src/families/services, packages/taste/src/families/flows, packages/taste/src/families/rows; folder private |
| `packages/taste/src/families/time` | none | index.ts | packages/taste/src/parts, packages/taste/src/tree | none | packages/taste/src/families/graphs, packages/taste/src/families/zones, packages/taste/src/families/pipelines, packages/taste/src/families/services, packages/taste/src/families/flows, packages/taste/src/families/rows; folder private |
| `packages/taste/src/families/window` | none | index.ts | packages/taste/src/tree | none | ; folder private |
| `packages/taste/src/families/zones` | none | index.ts | packages/taste/src/families/labels, packages/taste/src/parts, packages/taste/src/tree, packages/taste/src/variables | none | packages/taste/src/families/pipelines, packages/taste/src/families/services, packages/taste/src/families/flows, packages/taste/src/families/rows; folder private |
| `packages/taste/src/parts` | none | runtime: packages/taste/src/parts/index.ts; testing: packages/taste/src/parts/testing.ts | packages/taste/src/tree, packages/taste/src/variables | none | every pack; folder private |
| `packages/taste/src/tree` | none | runtime: packages/taste/src/tree/index.ts; testing: packages/taste/src/tree/testing.ts | packages/taste/files | none | every pack; folder private |
| `packages/taste/src/variables` | none | runtime: packages/taste/src/variables/index.ts; testing: packages/taste/src/variables/testing.ts | packages/taste/files, packages/taste/src/variables/formats | none | every pack; folder private |
| `packages/taste/src/variables/formats` | none | index.ts | packages/taste/files | none | every pack; folder private |
| `packages/theme` | core | none | none | none | every pack |
| `packages/usage` | core | src/index.ts | none | none | every pack |
| `patches` | none | none | none | none | every pack |
| `plugins` | none | none | none | none | every pack |
| `scripts` | none | none | none | none | every pack |
| `specs` | none | none | none | none | every pack |
| `tests` | none | fixtures/aira-source.pdf | none | none | every pack |
| `tooling` | none | licence/licence.json | none | none | every pack |
| `tooling/pdf` | none | font-shelf.mjs | none | none | every pack |
