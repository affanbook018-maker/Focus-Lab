# Third-party notices

Focus Lab is an educational project. It bundles the following third-party components.
Their licences require that the notice below stays with any copy you distribute.

## Shipped in the app (`web/`)

| Component | Version | Licence | Copyright holder |
|---|---|---|---|
| React, React DOM | 18.3.1 | MIT | Meta Platforms, Inc. and affiliates |
| Framer Motion | 11.11.17 | MIT | Framer B.V. |
| Bricolage Grotesque (font) | latin, latin-ext | SIL Open Font License 1.1 | The Bricolage Grotesque Project Authors |
| Figtree (font) | latin, latin-ext | SIL Open Font License 1.1 | The Figtree Project Authors |

MIT licence: permission is granted, free of charge, to use, copy, modify, merge, publish,
distribute, sublicense and sell copies of the software, provided the copyright notice and this
permission notice are included in all copies. The software is provided "as is", without warranty.

SIL OFL 1.1: the fonts may be used, embedded and redistributed (including commercially) as long as
they are not sold on their own and the licence stays with them. Full text: https://openfontlicense.org

## Build tools only (not shipped to users)

Vite and @vitejs/plugin-react (MIT), caniuse-lite (CC-BY-4.0), baseline-browser-mapping (Apache-2.0)
and other MIT/ISC/BSD packages in `ui/node_modules`. These run on the developer's computer to build
the page and are not part of the distributed app.

## Original work

All game logic, scoring, plan engine, interface artwork (inline SVG) and sound effects
(generated in code with the Web Audio API) are original to this project. No images, audio files,
or code were copied from other sources.

## Database

SQLite 3.45.3 (`sqlite3.dll`, `third_party/sqlite/sqlite3.h`) is in the public domain.
See https://www.sqlite.org/copyright.html. It stores all Focus Lab data in `data/focuslab.db`.
