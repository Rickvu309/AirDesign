export const npmPackages = [
  "Packages installed from npm keep their own licences. Three of them ask more than the MIT License of anyone who hands out a built copy:",
  "",
  "- libvips (@img/sharp-libvips-*), which sharp loads in the API as a shared library. Licence: LGPL-3.0-or-later. Pass on its licence and notice, offer its source, and leave it replaceable.",
  "- The sound encoder (@mediabunny/aac-encoder), which the editor loads only in a browser without its own when it makes a video. Licence: MPL-2.0, with an unmodified FFmpeg inside under LGPL-2.1-or-later. The built editor carries both licences in assets/film-sound-licenses. Its source, and how to build it with another FFmpeg, is at https://github.com/Vanilagy/mediabunny.",
  "- The Sentry command-line tool (sentry), installed with @sentry/node and never run by AirDesign. Licence: FSL-1.1-Apache-2.0, which allows any use except one that competes with Sentry.",
  "",
]
