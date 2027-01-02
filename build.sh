#!/usr/bin/env bash
set -euo pipefail

rm -rf dist
mkdir -p dist

# Publish the complete static app, including the ISO country directory used
# by Pages Functions to render /<country>/ and to localize the root route.
cp index.html styles.css app.js ai-model.js featured-video.js ai-videos.js ai-videos-watch.js ai-videos.css candidate-promotions.js candidate-promotions.css config.js favicon.svg robots.txt sitemap.xml country-catalog.json country-jobs-snapshot.json _routes.json _headers 2bf3c9d1044b436f84da220a4e68b05e.txt dist/
mkdir -p dist/promote-your-skills dist/talent
cp promote-your-skills/index.html dist/promote-your-skills/index.html
cp talent/index.html dist/talent/index.html
mkdir -p dist/ai-videos/watch dist/ai-videos/learning-guide
cp ai-videos/index.html dist/ai-videos/index.html
mkdir -p dist/earn-with-photos
cp earn-with-photos/index.html earn-with-photos/photo-earn.js earn-with-photos/photo-earn.css dist/earn-with-photos/
cp ai-videos/watch/index.html dist/ai-videos/watch/index.html
cp ai-videos/learning-guide/index.html dist/ai-videos/learning-guide/index.html

mkdir -p dist/admin
cp admin/index.html admin/admin.js admin/admin-login-v3.js admin/admin-dashboard-v4.js admin/admin-dashboard-v5.js admin/admin-dashboard-v6.js dist/admin/

echo "Workwell static site prepared in dist/"
