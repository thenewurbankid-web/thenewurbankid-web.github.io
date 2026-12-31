# Bigger wiki: what this page is made of

Bigger is a helper robot that learns English facts one line at a time. This page runs it fully in your browser:
nothing is sent anywhere, and what you teach is kept only in this browser (Save to file / Open file to move it).

## Third-party parts (unchanged)

| Part | Where in this page | Version / source | Licence |
|---|---|---|---|
| APE, the Attempto parser (Prolog sources) | `eb/ape/` | github.com/Attempto/APE commit 5f4d5354a45fb772763bf1a9543f508f15b28982, files unchanged; Clex (`clex_lexicon.pl`) left out and replaced by an empty file | LGPL-3.0 (`licenses/LGPL-3.0.txt`, `licenses/GPL-3.0.txt`) |
| SWI-Prolog in WebAssembly | `eb/swipl/` | npm `swipl-wasm` 8.3.1, `dist/swipl/` files byte-identical | BSD-2-Clause (`licenses/swipl-wasm-BSD-2.txt`) |
| AceWiki + HermiT + OWLAPI and the jars AceWiki ships, compiled to JavaScript by TeaVM 0.17.1 | `eb/acewiki/acewiki-teavm.js` | github.com/AceWiki/AceWiki commit d1e758d7484299e5a2d07376fd18810e6aca7ed0; rebuild recipe in `source/acewiki-rebuild/` gives this exact file (sha256 ee463f6f…ce61) | AceWiki, APE jar, OWLAPI, HermiT: LGPL-3.0; owllink, aterm: LGPL; Echo3: MPL-1.1/GPL-2/LGPL-2.1; commons-*, Xerces, xml-apis, TeaVM runtime: Apache-2.0; MSV, XStream: BSD; JDOM: JDOM licence; slf4j: MIT. See `licenses/` and `licenses/AceWiki-lib-README.txt` |
| Effect | `vendor/effect.js` | npm `effect` 4.2.3, bundled unchanged | MIT (`licenses/effect-MIT.txt`) |
| Preact Signals core | `vendor/signals.js` | npm `@preact/signals-core` 1.15.0, bundled unchanged | MIT (`licenses/preact-signals-core-MIT.txt`) |
| Figtree, Newsreader fonts | `fonts/` | Google Fonts | SIL OFL 1.1 (`fonts/OFL-*.txt`) |

Under the LGPL you may change and rebuild the LGPL parts: their sources are at the commits above, and
`source/acewiki-rebuild/` holds every file and step used to link them for this page.

## Bigger's own parts

The screen (`*.js`, `views/`), the adapters and the engine (`eb/engine2-4`, `eb/adapter*.mjs`), the lessons
(`eb/engine3/lessons/`, `eb/engine4/queue/`) and the Docs page data (`docs/data.json`, the source shown on the Docs page).
