#!/usr/bin/env bash
set -euo pipefail

INPUT_VERSION="${INPUT_VERSION:-}"
INPUT_FORCE="${INPUT_FORCE:-false}"
INPUT_PUBLISH_TAG="${INPUT_PUBLISH_TAG:-false}"
GITHUB_OUTPUT="${GITHUB_OUTPUT:-/dev/null}"

FULL_VERSION=""
if [[ -n "${INPUT_VERSION}" ]]; then
  FULL_VERSION="${INPUT_VERSION#v}"
  echo "Using manually specified version: ${FULL_VERSION}"
else
  # Primary source: Mojang/bedrock-samples version.json
  FULL_VERSION=$(curl -fsSL 'https://raw.githubusercontent.com/Mojang/bedrock-samples/main/version.json' | jq -r '.latest.version // empty' || true)
  if [[ -n "${FULL_VERSION}" ]]; then
    echo "Detected latest bedrock-samples version: ${FULL_VERSION}"
  fi

  # Fallback source: Mojang official Bedrock Dedicated Server download links API
  if [[ -z "${FULL_VERSION}" ]]; then
    echo "bedrock-samples version.json unavailable, falling back to BDS download links API..."
    API_JSON=$(curl -fsSL \
      -H 'user-agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36 Edg/137.0.0.0' \
      'https://net-secondary.web.minecraft-services.net/api/v1.0/download/links' || true)
    if [[ -n "${API_JSON}" ]]; then
      DOWNLOAD_URL=$(echo "${API_JSON}" | jq -r '.result.links[] | select(.downloadType == "serverBedrockLinux" or .downloadType == "serverBedrockWindows") | .downloadUrl' | head -n 1)
      if [[ "${DOWNLOAD_URL}" =~ ([0-9]+\.[0-9]+\.[0-9]+(\.[0-9]+)?) ]]; then
        FULL_VERSION="${BASH_REMATCH[1]}"
        echo "Detected fallback BDS version: ${FULL_VERSION} (from ${DOWNLOAD_URL})"
      fi
    fi
  fi
fi

if [[ -z "${FULL_VERSION}" ]]; then
  echo "::error::Failed to determine latest Minecraft Bedrock version."
  exit 1
fi

# Strip trailing hotfix segment when there are 3+ numeric segments:
#   1.26.66.1 -> 1.26.66
#   26.30.1   -> 26.30
IFS='.' read -ra PARTS <<< "${FULL_VERSION}"
if (( ${#PARTS[@]} >= 4 )); then
  MINOR_VERSION="${PARTS[0]}.${PARTS[1]}.${PARTS[2]}"
elif (( ${#PARTS[@]} == 3 )) && [[ "${PARTS[0]}" != "1" ]]; then
  MINOR_VERSION="${PARTS[0]}.${PARTS[1]}"
else
  MINOR_VERSION="${FULL_VERSION}"
fi

BASE_TAG="v${MINOR_VERSION}"
TAG="${BASE_TAG}"
DATA_REVISION=1
SHOULD_UPDATE="false"
SHOULD_TAG="false"

TAG_EXISTS="false"
if git rev-parse -q --verify "refs/tags/${BASE_TAG}" >/dev/null || git rev-parse -q --verify "refs/tags/${MINOR_VERSION}" >/dev/null; then
  TAG_EXISTS="true"
fi

if [[ "${TAG_EXISTS}" == "false" ]]; then
  SHOULD_UPDATE="true"
  SHOULD_TAG="true"
  echo "New MC version detected; will publish ${TAG} (revision ${DATA_REVISION})."
elif [[ "${INPUT_FORCE}" != "true" ]]; then
  echo "Tag ${BASE_TAG} already exists and force!=true. Skipping update."
else
  SHOULD_UPDATE="true"
  if [[ "${INPUT_PUBLISH_TAG}" == "true" ]]; then
    rev=2
    while git rev-parse -q --verify "refs/tags/${BASE_TAG}-r${rev}" >/dev/null; do
      ((rev++))
    done
    TAG="${BASE_TAG}-r${rev}"
    DATA_REVISION="${rev}"
    SHOULD_TAG="true"
    echo "Force update with publish_tag=true; will publish immutable revision tag ${TAG}."
  else
    echo "Force rolling update on data branch without creating a new tag."
  fi
fi

echo "Resolved version: full=${FULL_VERSION}, minor=${MINOR_VERSION}, tag=${TAG}, revision=${DATA_REVISION}, should_update=${SHOULD_UPDATE}, should_tag=${SHOULD_TAG}"

{
  echo "should_update=${SHOULD_UPDATE}"
  echo "should_tag=${SHOULD_TAG}"
  echo "version=${MINOR_VERSION}"
  echo "full_version=${FULL_VERSION}"
  echo "tag=${TAG}"
  echo "data_revision=${DATA_REVISION}"
} >> "${GITHUB_OUTPUT}"
