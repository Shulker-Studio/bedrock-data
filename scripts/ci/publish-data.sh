#!/usr/bin/env bash
set -euo pipefail

TARGET_TAG="${TARGET_TAG:?TARGET_TAG is required}"
FULL_VERSION="${FULL_VERSION:?FULL_VERSION is required}"
SHOULD_TAG="${SHOULD_TAG:-false}"
DIST_DIR="${1:-data-dist}"
PREV_DIR="${2:-prev-data}"

ORIG_REF=$(git rev-parse --abbrev-ref HEAD)

TMP_OUT=$(mktemp -d)
trap 'rm -rf "${TMP_OUT}"' EXIT

cp -R "${DIST_DIR}/." "${TMP_OUT}/"
rm -rf "${PREV_DIR}" "${DIST_DIR}"

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

if git ls-remote --exit-code --heads origin data >/dev/null 2>&1; then
  git fetch origin data
  git checkout -B data origin/data
else
  git checkout --orphan data
  git rm -rfq --ignore-unmatch .
fi

rsync -a --delete --exclude='.git' "${TMP_OUT}/" ./

git add -A
CHANGED_FILES=$(git diff --cached --name-only | wc -l | tr -d ' ')
echo "Changed files on data branch: ${CHANGED_FILES}"
if ! git diff --cached --quiet; then
  git commit -m "chore(data): update MCBE resources for ${TARGET_TAG} (${FULL_VERSION})"
else
  echo "No resource changes on data branch."
fi

git push origin data

if [[ "${SHOULD_TAG}" == "true" ]]; then
  if git rev-parse -q --verify "refs/tags/${TARGET_TAG}" >/dev/null; then
    echo "::error::Refusing to overwrite immutable tag ${TARGET_TAG}"
    exit 1
  fi
  git tag -a "${TARGET_TAG}" -m "Bedrock Data ${TARGET_TAG} (${FULL_VERSION})"
  git push origin "refs/tags/${TARGET_TAG}"
  echo "Published immutable tag ${TARGET_TAG}."
else
  echo "Updated rolling data branch without creating a tag."
fi

if [[ "${ORIG_REF}" != "HEAD" && "${ORIG_REF}" != "data" ]]; then
  git checkout -f "${ORIG_REF}"
fi
