#!/usr/bin/env bash
# build.sh: build the three page demos from the unchanged AceWiki jars, APE sources and swipl-wasm.
#   AW_LIB     AceWiki's WEB-INF/lib (from `ant createwebapps`)
#   APE_SRC    APE source folder (prolog/, get_ape_results.pl)
#   SWIPL      swipl-wasm dist/swipl folder (swipl-web.js, .wasm, .data)
#   GATE       the gate adapter Gate.java (copied in unchanged)
#   OUT        where the built pages go
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
: "${AW_LIB:?set AW_LIB}" "${APE_SRC:?set APE_SRC}" "${SWIPL:?set SWIPL}" "${GATE:?set GATE}" "${OUT:?set OUT}"
WORK="$OUT/.work"; mkdir -p "$WORK" "$OUT"
mvn() { command mvn -B -q "$@"; }

# 1. tools: StubGen (JDK class -> same declarations, every body throws)
mvn dependency:get -Dartifact=org.ow2.asm:asm:9.10.1 >/dev/null
ASM="$HOME/.m2/repository/org/ow2/asm/asm/9.10.1/asm-9.10.1.jar"
mkdir -p "$WORK/gen"; javac -nowarn -cp "$ASM" -d "$WORK/gen" "$HERE/tools/StubGen.java"
stubs() { # stubs LISTFILE RESOURCESDIR
  rm -rf "$2/java" "$2/javax" "$2/org/ietf" "$2/com"; java -cp "$WORK/gen:$ASM" StubGen "$2" $(grep -v '^org.ietf' "$1"); }

# 2. jars into the local Maven repository (attempto-ape without its three APE connectors)
inst() { mvn install:install-file -Dfile="$1" -DgroupId=local.aw -DartifactId="$2" -Dversion=1 -Dpackaging=jar -DgeneratePom=true >/dev/null; }
for j in "$AW_LIB"/*.jar; do a=$(basename "$j" .jar); [ "$a" = attempto-ape ] || inst "$j" "$a"; done
rm -rf "$WORK/ape-jar"; mkdir -p "$WORK/ape-jar"; (cd "$WORK/ape-jar" && unzip -qo "$AW_LIB/attempto-ape.jar" && rm -rf META-INF/maven ch/uzh/ifi/attempto/ape/APELocal.class ch/uzh/ifi/attempto/ape/APESocket.class ch/uzh/ifi/attempto/ape/APEWebservice.class && jar cf ../attempto-ape-page.jar .)
inst "$WORK/attempto-ape-page.jar" attempto-ape-page

# 3. APE files for the page (Clex, GPL, left out; an empty file stands in)
ape_files() { # ape_files DEST
  mkdir -p "$1/swipl" "$1/ape"; cp "$SWIPL"/swipl-web.js "$SWIPL"/swipl-web.wasm "$SWIPL"/swipl-web.data "$1/swipl/"
  (cd "$APE_SRC" && find prolog -type f \( -name '*.pl' -o -name '*.fit' \) ! -name clex_lexicon.pl) > "$1/files.txt"
  while read -r f; do mkdir -p "$1/ape/$(dirname "$f")"; cp "$APE_SRC/$f" "$1/ape/$f"; done < "$1/files.txt"
  cp "$APE_SRC/get_ape_results.pl" "$1/ape/"; echo get_ape_results.pl >> "$1/files.txt"
  echo "% empty stand-in: Clex (GPL) is not loaded" > "$1/ape/prolog/lexicon/clex_lexicon.pl"; echo prolog/lexicon/clex_lexicon.pl >> "$1/files.txt"; }

# 4. trial 1: APE alone in a page
ape_files "$OUT/ape-page"; cp "$HERE/ape-page/index.html" "$OUT/ape-page/"
cat "$APE_SRC/../ape-wasm/ulex.pl" "$HERE/ape-page/ulex-extra.pl" > "$OUT/ape-page/ulex.pl" 2>/dev/null || cp "$HERE/ape-page/ulex-extra.pl" "$OUT/ape-page/ulex.pl"

# 6. the AceWiki engine (Gate.run) through TeaVM, APE in swipl-wasm
rm -rf "$WORK/eng"; cp -r "$HERE/engine-teavm" "$WORK/eng"; cp "$GATE" "$WORK/eng/src/main/java/Gate2.java"
stubs "$WORK/eng/stubs.txt" "$WORK/eng/src/main/resources"
mkdir -p "$WORK/eng/shimout" "$WORK/eng/src/main/resources/java/text"
javac -nowarn --patch-module java.base="$WORK/eng/shimsrc" -d "$WORK/eng/shimout" "$WORK/eng/shimsrc/java/text/Collator.java"
cp "$WORK/eng/shimout/java/text/Collator.class" "$WORK/eng/src/main/resources/java/text/"
(cd "$WORK/eng" && mvn clean package)
ape_files "$OUT/engine-page"; cp "$HERE/engine-teavm/page/index.html" "$OUT/engine-page/"; cp "$WORK/eng/target/js/classes.js" "$OUT/engine-page/acewiki-teavm.js"
echo "built into $OUT: ape-page/ owl-teavm/ engine-page/ (serve with: node tools/serve.mjs $OUT 8411)"
