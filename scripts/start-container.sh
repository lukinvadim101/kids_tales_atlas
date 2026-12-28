#!/bin/sh
set -eu
# Mounted disks may belong to root. PGlite also creates a sibling lock directory.
install -d -m 700 -o node -g node /data/atlas
export ATLAS_DB_DIR=/data/atlas/catalog
exec gosu node node server/index.mjs
