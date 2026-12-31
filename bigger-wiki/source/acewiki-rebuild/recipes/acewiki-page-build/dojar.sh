# block: AceWiki in the page
# dojar.sh <jar>: swap blocking calls in every class of a jar (page build only)
set -e; J="$1"; D=$(mktemp -d); (cd $D && unzip -qo "$J" && rm -f META-INF/*.SF META-INF/*.RSA META-INF/*.DSA && find . -name '*.class' > /tmp/cls.txt && java -cp "/tmp/tv/patch/out:$ASM" Patch $(cat /tmp/cls.txt) 2>/dev/null | grep -v ": 0 calls" || true; jar cf "$J" .); rm -rf $D
