#!/usr/bin/env bash
# Make a phone-quality copy: 300-3400 Hz, 8 kHz, G.711 mu-law, then back to 16 kHz for the models.
# Usage: bash phone.sh in.wav out.wav
set -euo pipefail
ffmpeg -v error -y -i "$1" -ac 1 -af "highpass=f=300,lowpass=f=3400" -ar 8000 -c:a pcm_mulaw -f wav - |
  ffmpeg -v error -y -i - -ar 16000 -c:a pcm_s16le "$2"
