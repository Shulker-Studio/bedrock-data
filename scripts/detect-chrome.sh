#!/usr/bin/env bash
set -euo pipefail

GITHUB_ENV="${GITHUB_ENV:-/dev/null}"
GITHUB_OUTPUT="${GITHUB_OUTPUT:-/dev/null}"

CHROME_BIN=$(command -v google-chrome || command -v google-chrome-stable || true)
if [[ -n "${CHROME_BIN}" ]]; then
  echo "CHROME_PATH=${CHROME_BIN}" >> "${GITHUB_ENV}"
  echo "installed=true" >> "${GITHUB_OUTPUT}"
  echo "Found preinstalled Chrome at ${CHROME_BIN}"
else
  echo "installed=false" >> "${GITHUB_OUTPUT}"
  echo "No preinstalled Chrome found."
fi
