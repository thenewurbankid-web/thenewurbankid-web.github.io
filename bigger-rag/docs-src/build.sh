#!/bin/sh
# Regenerates the API reference (bigger-rag/api/) from the JSDoc in the page's files, from a clean folder, then checks every link.
# Needs: npm i jsdoc clean-jsdoc-theme   (run from bigger-rag/docs-src). The site root needs .nojekyll (api/ has "_" folders).
set -e
cd "$(dirname "$0")"
rm -rf ../api
npx jsdoc -c conf.json -d ../api bigger-api.js ../rag.js ../llm.js ../data.js ../table.js ../tools.js ../cards.js ../emb.js ../dict.js ../agent.js
node check-api.mjs
node gen-stats.mjs > /dev/null
node gen-spec-examples.mjs > /dev/null
