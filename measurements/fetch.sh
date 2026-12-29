#!/usr/bin/env bash
# fetch.sh <repo> <revision> <local folder> <pattern>...   Public files only, no login. Stops under 12 GB free.
set -euo pipefail
cd "$(dirname "$0")"; . ./env.sh
repo=$1 rev=$2 dir=$3; shift 3
free=$(df -k . | awk 'NR==2{print int($4*1024/1e9)}'); echo "$free GB free before $repo"
[ "$free" -ge 12 ] || { echo "STOP: only $free GB free"; exit 3; }
type=(); case "$repo" in omi-health/*|ekacare/*) type=(--repo-type dataset);; esac
hf download "$repo" ${type[@]+"${type[@]}"} --revision "$rev" --local-dir "$dir" --max-workers 3 --include "$@"
du -sh "$dir"
