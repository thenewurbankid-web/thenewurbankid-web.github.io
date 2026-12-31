# Rebuilding the AceWiki part of the page

`eb/acewiki/acewiki-teavm.js` is AceWiki (LGPL-3.0, commit d1e758d) with HermiT, OWLAPI and the other jars
AceWiki ships in its `lib/`, compiled to JavaScript by TeaVM 0.17.1. AceWiki's own code is not changed.
For the page build only, a small bytecode step (`recipes/acewiki-page-build/src/Patch.java`) swaps calls a page
can't make: `Object.wait()` returns at once, URL connections never open, and HermiT's InterruptFlag has no timer.

Run `./rebuild.sh`. It gives the same file, byte for byte (sha256 ee463f6f5eeb8d396f784c27c990348faf6bfe0ce3b91e7cc1ff8aab4bd5ce61).

- `recipes/engine-teavm/`: the TeaVM project (pom, shims, stub list). `recipes/Gate2.java`: the adapter Bigger talks to.
- `recipes/acewiki-page-build/`: the page-only swaps. `recipes/tools/StubGen.java`: makes stubs for JDK classes TeaVM lacks.
- Inputs: AceWiki on GitHub (its third-party jars are checked in under `lib/`), Maven Central (TeaVM, Xerces 2.12.2,
  xml-apis, slf4j, asm 9.10.1), Apache Ant 1.10.14 from archive.apache.org.
