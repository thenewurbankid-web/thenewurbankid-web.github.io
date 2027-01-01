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

Bigger's own code is under the Apache License 2.0 (`LICENSE`); keep `NOTICE` ("This product includes Bigger") when you
pass it on. That covers the screen (`*.js`, `views/`, `*.html`, `style.css`), the adapters and the engines
(`eb/adapter*.mjs`, `eb/wiki4.mjs`, `eb/boot.js`, `eb/shims/`, `eb/engine2/`, `eb/engine3/*.mjs`, `eb/engine4/src/`),
the Docs page data (`docs/data.json`) and the AceWiki page-build files in `source/acewiki-rebuild/` that are ours
(`page-build.sh`, `rebuild.sh`, `recipes/`).

Not covered by it:
- the lessons (`eb/engine3/lessons/`, `eb/engine4/queue/`), which have no licence yet;
- every third-party part in the table above, which keeps its own licence;
- in `source/acewiki-rebuild/recipes/`, the files that take the place of AceWiki and HermiT classes
  (`acewiki-page-build/src/InterruptFlag.java`, `engine-teavm/src/main/java/ch/uzh/ifi/attempto/ape/APE*.java`):
  they go with the LGPL-3.0 of the parts they replace.
