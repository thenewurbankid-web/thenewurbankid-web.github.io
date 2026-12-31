#!/usr/bin/env bash
# rebuild.sh: rebuilds eb/acewiki/acewiki-teavm.js from public source and prints its sha256.
# Expected: ee463f6f5eeb8d396f784c27c990348faf6bfe0ce3b91e7cc1ff8aab4bd5ce61 (2,940,583 bytes), byte-identical (checked Dec 31 2026).
# Needs: JDK 21, Maven 3.9, git, curl. Takes about 2 minutes after downloads. Works in ./work-root (or $R).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; export R="${R:-$(pwd)/work-root}"; mkdir -p "$R"
# 1. AceWiki at the pinned commit, built with Apache Ant 1.10.14
[ -d "$R/aw" ] || git clone -q https://github.com/AceWiki/AceWiki.git "$R/aw"
git -C "$R/aw" checkout -q d1e758d7484299e5a2d07376fd18810e6aca7ed0
if ! command -v ant >/dev/null; then
  [ -d "$R/apache-ant-1.10.14" ] || curl -sL https://archive.apache.org/dist/ant/binaries/apache-ant-1.10.14-bin.tar.gz | tar xz -C "$R"
  export PATH="$R/apache-ant-1.10.14/bin:$PATH"
fi
(cd "$R/aw" && ant -q createwebapps)
# 2. the page build: Patch over every AceWiki lib jar (and Maven's xercesImpl), InterruptFlag taken out of HermiT, TeaVM 0.17.1 with async off
export PATCHJARS="$(cd "$R/aw/war/WEB-INF/lib" && ls *.jar | sed 's/\.jar$//' | tr '\n' ' ')"
bash "$HERE/page-build.sh"
