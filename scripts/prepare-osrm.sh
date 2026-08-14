#!/bin/bash
# Prepare OSRM routing data from OpenStreetMap extract
# Usage: ./scripts/prepare-osrm.sh <osm-file-or-url>
# Example: ./scripts/prepare-osrm.sh https://download.geofabrik.de/europe/monaco-latest.osm.pbf

set -euo pipefail

OSM_FILE="${1:-}"
OSRM_DIR="$(cd "$(dirname "$0")/../infrastructure/osrm-data" && pwd)"

if [ -z "$OSM_FILE" ]; then
  echo "Usage: $0 <osm-file-or-url>"
  echo "Example: $0 https://download.geofabrik.de/europe/monaco-latest.osm.pbf"
  exit 1
fi

mkdir -p "$OSRM_DIR"

# Download if URL
if [[ "$OSM_FILE" == http* ]]; then
  echo "Downloading $OSM_FILE..."
  curl -L -o "$OSRM_DIR/planet-latest.osm.pbf" "$OSM_FILE"
  OSM_FILE="$OSRM_DIR/planet-latest.osm.pbf"
fi

# Copy into infra dir if external file
if [[ "$OSM_FILE" != "$OSRM_DIR/planet-latest.osm.pbf" ]]; then
  cp "$OSM_FILE" "$OSRM_DIR/planet-latest.osm.pbf"
fi

# Process with OSRM
echo "Processing OSM data with OSRM..."
docker run --rm \
  -v "$OSRM_DIR:/data" \
  osrm/osrm-backend:v5.25.0 \
  osrm-extract -p /opt/car.lua /data/planet-latest.osm.pbf

docker run --rm \
  -v "$OSRM_DIR:/data" \
  osrm/osrm-backend:v5.25.0 \
  osrm-partition /data/planet-latest.osrm

docker run --rm \
  -v "$OSRM_DIR:/data" \
  osrm/osrm-backend:v5.25.0 \
  osrm-customize /data/planet-latest.osrm

echo "OSRM data ready. Start with: docker compose up osrm"
