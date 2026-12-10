#!/usr/bin/env bash
set -euo pipefail

rm -rf dist
mkdir -p dist
cp index.html styles.css app.js ai-model.js config.js favicon.svg robots.txt sitemap.xml 1886391a268c413a8ed70ee647da0932.txt dist/

# Route job SEO pages, the live sitemap, and the IndexNow key through Pages Functions.
cat > dist/_routes.json <<'EOF'
{"version":1,"include":["/jobs","/jobs/","/jobs/*","/sitemap.xml","/1886391a268c413a8ed70ee647da0932.txt"],"exclude":[]}
EOF

echo "Workwell static site prepared in dist/"
