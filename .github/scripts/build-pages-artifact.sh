#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
OUTPUT="${1:-_site}"
if [[ "$OUTPUT" != /* ]]; then OUTPUT="$ROOT/$OUTPUT"; fi
if [[ "$OUTPUT" == "$ROOT" ]]; then
  echo "Refusing to replace repository root." >&2
  exit 1
fi

node "$ROOT/scripts/generate-mirror-plan-data.mjs" --check
node "$ROOT/scripts/validate-mirror-plan-data.mjs"

rm -rf "$OUTPUT"
mkdir -p "$OUTPUT/data"

find "$ROOT" -maxdepth 1 -type f -name '*.html' -exec cp {} "$OUTPUT/" \;
for file in robots.txt sitemap.xml favicon.ico .nojekyll; do
  [[ -f "$ROOT/$file" ]] && cp "$ROOT/$file" "$OUTPUT/$file"
done

for directory in auth asset assets styles; do
  cp -R "$ROOT/$directory" "$OUTPUT/$directory"
done
mkdir -p "$OUTPUT/scripts"
find "$ROOT/scripts" -maxdepth 1 -type f -name '*.js' -exec cp {} "$OUTPUT/scripts/" \;

for file in MANIFEST.json news-index.json source-locations.json mirror-plan-status.json briefing-sources.json briefing-candidates.json; do
  cp "$ROOT/data/$file" "$OUTPUT/data/$file"
done

mkdir -p "$OUTPUT/data/schemas"
cp "$ROOT/data/schemas/mirror-plan-status.schema.json" "$OUTPUT/data/schemas/mirror-plan-status.schema.json"
cp "$ROOT/data/schemas/mirror-plan-experiment.schema.json" "$OUTPUT/data/schemas/mirror-plan-experiment.schema.json"

while IFS= read -r name; do
  [[ "$name" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}(-v[0-9]+)?$ ]] || continue
  [[ -d "$ROOT/data/$name" ]] || { echo "Missing manifest directory: data/$name" >&2; exit 1; }
  cp -R "$ROOT/data/$name" "$OUTPUT/data/$name"
done < <(node -e 'const fs=require("fs"); JSON.parse(fs.readFileSync(process.argv[1], "utf8")).forEach((id)=>console.log(id))' "$ROOT/data/MANIFEST.json")

for name in works gpt-image2-handbook mirror-plan; do
  cp -R "$ROOT/data/$name" "$OUTPUT/data/$name"
done

find "$OUTPUT" -name '._*' -delete
find "$OUTPUT" -name '.DS_Store' -delete
touch "$OUTPUT/.nojekyll"
node "$ROOT/scripts/prepare-pages-artifact.mjs" "$OUTPUT"
node "$ROOT/scripts/prune-news-image-copies.mjs" "$OUTPUT"
find "$OUTPUT" -name '._*' -delete
find "$OUTPUT" -name '.DS_Store' -delete

# Standalone dependency lock. Only generated archive copies are compressed.
media="$(mktemp -d)"
cp "$ROOT/.github/scripts/archive-media/"{compact.mjs,package.json,package-lock.json} "$media/"
trap 'rm -rf -- "$media"' EXIT
npm ci --prefix "$media" --no-audit --no-fund --ignore-scripts --prefer-offline
node "$media/compact.mjs" "$OUTPUT"

file_count="$(find "$OUTPUT" -type f | wc -l | tr -d ' ')"
size_kb="$(du -sk "$OUTPUT" | awk '{print $1}')"
if (( size_kb > 900000 )); then
  echo "::warning::Public artifact is near the Pages capacity limit; see the media migration plan in docs/NEWS-OPERATIONS.md."
fi
echo "pages_artifact_ready files=$file_count size_kb=$size_kb output=$OUTPUT"
