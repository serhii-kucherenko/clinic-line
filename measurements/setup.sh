#!/usr/bin/env bash
# qwen-asr goes in without its Japanese and Korean text tools and its web demo: this test is English only,
# and one of those tools (dynet) has no build for this Python.
set -euo pipefail
cd "$(dirname "$0")"; . ./env.sh
[ -d .venv ] || uv venv --python /opt/homebrew/bin/python3.12 .venv
. .venv/bin/activate
uv pip install --only-binary :all: torch==2.16.0 transformers==4.57.6 accelerate==1.12.0 peft==0.22.0 \
  librosa==1.0.1 soundfile==0.14.0 pyarrow==27.0.0 qwen-omni-utils==0.0.9 pytz
uv pip install --only-binary :all: --no-deps qwen-asr==0.0.6
uv pip freeze > requirements.lock.txt
du -sh .venv .cache
