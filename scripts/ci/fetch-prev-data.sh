#!/usr/bin/env bash
set -euo pipefail

OUT_DIR="${1:-prev-data}"
mkdir -p "${OUT_DIR}"

if git ls-remote --exit-code --heads origin data >/dev/null 2>&1; then
  git fetch --depth 1 origin data
  git archive origin/data | tar -x -C "${OUT_DIR}"
  echo "Loaded existing data branch into ${OUT_DIR}/ for incremental hash reuse."
else
  echo "No existing remote data branch found; performing full initial render."
fi
