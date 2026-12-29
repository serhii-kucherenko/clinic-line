#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
rev() { awk -v r="$1" '$1==r{print $2}' models/revisions.txt; }
get() { bash fetch.sh "$1" "$(rev "$1")" "models/$2" "${@:3}"; }
get openai/whisper-large-v3-turbo whisper-turbo model.safetensors '*.json' '*.txt'
get Qwen/Qwen3-ASR-0.6B qwen3-asr model.safetensors '*.json' '*.txt'
get CobuildX-AI/cbx-healthcare-speech-to-text-0.6B cbx 'adapter_*' '*.md' '*.json' '*.py'
echo ALL DONE
