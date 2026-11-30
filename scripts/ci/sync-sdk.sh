#!/usr/bin/env bash
set -euo pipefail

SDK_DIR="${1:-sdk-dist}"
ORIG_REF=$(git rev-parse --abbrev-ref HEAD)

TMP_SDK=$(mktemp -d)
trap 'rm -rf "${TMP_SDK}"' EXIT

cp -R "${SDK_DIR}/." "${TMP_SDK}/"
rm -rf "${SDK_DIR}"

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

if git ls-remote --exit-code --heads origin data >/dev/null 2>&1; then
  git fetch origin data
  git checkout -B data origin/data
else
  git checkout --orphan data
  git rm -rfq --ignore-unmatch .
fi

mkdir -p ./sdk
rsync -a --delete "${TMP_SDK}/" ./sdk/

git add -A sdk/
if ! git diff --cached --quiet; then
  git commit -m "chore(sdk): sync standalone SDK bundles from ${ORIG_REF}"
  git push origin data
else
  echo "No SDK changes on data branch."
fi

if [[ "${ORIG_REF}" != "HEAD" && "${ORIG_REF}" != "data" ]]; then
  git checkout -f "${ORIG_REF}"
fi
