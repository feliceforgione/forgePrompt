#!/usr/bin/env sh
# Build the Docker image from a commit and scan it with Grype.
# Usage: sh scripts/scan-image.sh [commit]   (default: HEAD)
#
# Builds from `git archive <commit>`, so uncommitted changes are not included.
# NEXT_PUBLIC_* build args come from .env.local, mirroring Coolify's
# "Build Variable" settings.
set -eu

ref="${1:-HEAD}"
root="$(git rev-parse --show-toplevel)"
sha="$(git rev-parse --short "$ref")"
tag="forgeprompt-scan:$sha"

for tool in docker grype; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "scan-image: '$tool' not found on PATH" >&2
    exit 1
  fi
done
if ! docker info >/dev/null 2>&1; then
  echo "scan-image: Docker is not running" >&2
  exit 1
fi

# Collect NEXT_PUBLIC_* from .env.local as --build-arg pairs (quotes stripped)
set --
if [ -f "$root/.env.local" ]; then
  while IFS= read -r line || [ -n "$line" ]; do
    line="$(printf '%s' "$line" | tr -d '\r')"
    case "$line" in
      NEXT_PUBLIC_*=*)
        name="${line%%=*}"
        value="${line#*=}"
        value="${value#\"}"; value="${value%\"}"
        value="${value#\'}"; value="${value%\'}"
        set -- "$@" --build-arg "$name=$value"
        ;;
    esac
  done < "$root/.env.local"
else
  echo "scan-image: warning: no .env.local, building without NEXT_PUBLIC_* values" >&2
fi

log="$(mktemp)"
cleanup() {
  docker rmi "$tag" >/dev/null 2>&1 || true
  rm -f "$log"
}
trap cleanup EXIT

echo "scan-image: building $sha (output in log; shown on failure)..."
if ! git -C "$root" archive --format=tar "$ref" | docker build "$@" -t "$tag" - >"$log" 2>&1; then
  tail -n 40 "$log" >&2
  echo "scan-image: docker build failed" >&2
  exit 1
fi

# Update the vulnerability DB as its own visible step: an update can mean a
# multi-GB download, which looks like a hang when it happens silently mid-scan.
echo "scan-image: checking Grype DB (an update can be a large download)..."
if ! grype db check >/dev/null 2>&1; then
  echo "scan-image: updating Grype DB..."
  grype db update
fi

echo "scan-image: scanning $tag (fail on critical, fixed only)..."
GRYPE_DB_AUTO_UPDATE=false grype "$tag" --only-fixed --fail-on critical
echo "scan-image: passed"
