#!/usr/bin/env bash
set -euo pipefail

rm -rf dist
mkdir -p dist

# Publish the complete static app, including the ISO country directory used
# by Pages Functions to render /<country>/ and to localize the root route.
cp index.html styles.css app.js ai-model.js config.js favicon.svg robots.txt sitemap.xml country-catalog.json _routes.json _headers 1886391a268c413a8ed70ee647da0932.txt dist/
mkdir -p dist/admin
cp admin/index.html admin/admin.js admin/admin-login-v3.js admin/admin-dashboard-v4.js admin/admin-dashboard-v5.js admin/admin-dashboard-v6.js dist/admin/

echo "Workwell static site prepared in dist/"
