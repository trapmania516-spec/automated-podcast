#!/usr/bin/env bash
set -euo pipefail

rm -rf dist
mkdir -p dist
cp index.html styles.css app.js ai-model.js config.js favicon.svg robots.txt sitemap.xml dist/

echo "Workwell static site prepared in dist/"
