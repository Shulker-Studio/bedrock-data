#!/usr/bin/env bash
set -euo pipefail

WEB_DIR="${1:-site-dist}"

TMP_WEB=$(mktemp -d)
trap 'rm -rf "${TMP_WEB}"' EXIT

cp -R "${WEB_DIR}/." "${TMP_WEB}/"
touch "${TMP_WEB}/.nojekyll"

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

if git ls-remote --exit-code --heads origin gh-pages >/dev/null 2>&1; then
  git fetch origin gh-pages
  git checkout -B gh-pages origin/gh-pages
else
  git checkout --orphan gh-pages
  git rm -rfq --ignore-unmatch .
fi

rsync -a --delete --exclude='.git' "${TMP_WEB}/" ./

git add -A
if ! git diff --cached --quiet; then
  git commit -m "chore(web): update preview site from main"
  git push origin gh-pages
else
  echo "No changes to gh-pages."
fi
