#!/usr/bin/env bash
# page variant of recipes/build.sh, engine part only. Args: PATCHJARS (space list of jar basenames to run Patch over)
set -euo pipefail
R="${R:-$(pwd)/work-root}"; H="$(cd "$(dirname "$0")" && pwd)/recipes"; PB=$H/acewiki-page-build; WORK=$R/work; OUT=$R/out
PATCHJARS="${PATCHJARS:-HermiT}"
mkdir -p $WORK $OUT
mvn() { command mvn -B -q "$@"; }
mvn dependency:get -Dartifact=org.ow2.asm:asm:9.10.1 >/dev/null
ASM="$HOME/.m2/repository/org/ow2/asm/asm/9.10.1/asm-9.10.1.jar"
mkdir -p $WORK/gen; javac -nowarn -cp "$ASM" -d $WORK/gen $H/tools/StubGen.java
# jars: copy, patch
rm -rf $WORK/awlib; cp -r $R/aw/war/WEB-INF/lib $WORK/awlib; AW_LIB=$WORK/awlib
mkdir -p $WORK/patch; javac -nowarn -cp "$ASM" -d $WORK/patch $PB/src/Patch.java
for jn in $PATCHJARS; do J=$AW_LIB/$jn.jar; D=$(mktemp -d); (cd $D && unzip -qo "$J" && rm -f META-INF/*.SF META-INF/*.RSA META-INF/*.DSA && { [ "$jn" != HermiT ] || rm -f org/semanticweb/HermiT/tableau/InterruptFlag*.class; } && find . -name '*.class' > $WORK/cls.txt && java -cp "$WORK/patch:$ASM" Patch $(cat $WORK/cls.txt) 2>/dev/null | grep -v ": 0 calls" | sed "s|^|$jn |" || true; jar cf "$J" .); rm -rf $D; done
# Xerces from Maven: patch it in place in the local repository (backup kept)
mvn dependency:get -Dartifact=xerces:xercesImpl:2.12.2 >/dev/null
XJ=$HOME/.m2/repository/xerces/xercesImpl/2.12.2/xercesImpl-2.12.2.jar; [ -f $XJ.orig ] || cp $XJ $XJ.orig; cp $XJ.orig $AW_LIB/xercesImpl-2.12.2.jar.x
J=$XJ; cp $XJ.orig $J; jn=xerces; D=$(mktemp -d); (cd $D && unzip -qo "$J" && rm -f META-INF/*.SF META-INF/*.RSA META-INF/*.DSA && find . -name '*.class' > $WORK/cls.txt && java -cp "$WORK/patch:$ASM" Patch $(cat $WORK/cls.txt) 2>/dev/null | grep -v ": 0 calls" | sed "s|^|$jn |" || true; jar cf "$J" .); rm -rf $D; rm -f $AW_LIB/xercesImpl-2.12.2.jar.x
inst() { mvn install:install-file -Dfile="$1" -DgroupId=local.aw -DartifactId="$2" -Dversion=1 -Dpackaging=jar -DgeneratePom=true >/dev/null; }
for j in "$AW_LIB"/*.jar; do a=$(basename "$j" .jar); [ "$a" = attempto-ape ] || inst "$j" "$a"; done
rm -rf $WORK/ape-jar; mkdir -p $WORK/ape-jar; (cd $WORK/ape-jar && unzip -qo "$AW_LIB/attempto-ape.jar" && rm -rf META-INF/maven ch/uzh/ifi/attempto/ape/APELocal.class ch/uzh/ifi/attempto/ape/APESocket.class ch/uzh/ifi/attempto/ape/APEWebservice.class && jar cf ../attempto-ape-page.jar .)
inst $WORK/attempto-ape-page.jar attempto-ape-page
# engine
E=$WORK/eng; rm -rf $E; cp -r $H/engine-teavm $E; cp $H/Gate2.java $E/src/main/java/Gate2.java
cp $PB/src/PageMain.java $E/src/main/java/PageMain.java
mkdir -p $E/src/main/java/hermitpage $E/src/main/java/org/semanticweb/HermiT/tableau
cp $PB/src/hermitpage/*.java $E/src/main/java/hermitpage/; cp $PB/src/InterruptFlag.java $E/src/main/java/org/semanticweb/HermiT/tableau/
sed -i 's#<asyncEnabled>true</asyncEnabled>#<asyncEnabled>false</asyncEnabled>#' $E/pom.xml
rm -rf $E/src/main/resources/java $E/src/main/resources/javax $E/src/main/resources/org/ietf $E/src/main/resources/com
java -cp "$WORK/gen:$ASM" StubGen $E/src/main/resources $(grep -v '^org.ietf' $E/stubs.txt)
mkdir -p $E/shimout $E/src/main/resources/java/text
javac -nowarn --patch-module java.base=$E/shimsrc -d $E/shimout $E/shimsrc/java/text/Collator.java
cp $E/shimout/java/text/Collator.class $E/src/main/resources/java/text/
(cd $E && mvn clean package)
cp $E/target/js/classes.js $OUT/acewiki-teavm.js; sha256sum $OUT/acewiki-teavm.js; stat -c %s $OUT/acewiki-teavm.js
