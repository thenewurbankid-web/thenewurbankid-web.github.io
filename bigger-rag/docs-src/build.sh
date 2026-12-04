#!/bin/sh
# Regenerates the API reference (bigger-rag/api/) from the JSDoc in rag.js, llm.js, data.js, table.js, tools.js and docs-src/bigger-api.js.
# Needs: npm i jsdoc clean-jsdoc-theme   (run from bigger-rag/docs-src)
set -e
cd "$(dirname "$0")"
rm -rf ../api
npx jsdoc -c conf.json -d ../api bigger-api.js ../rag.js ../llm.js ../data.js ../table.js ../tools.js
