# Source this first: every cache and temporary file stays inside clinic-line.
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]:-${(%):-%x}}")" && pwd -P)"
export HF_HOME="$ROOT/.cache/hf" UV_CACHE_DIR="$ROOT/.cache/uv" PIP_CACHE_DIR="$ROOT/.cache/pip" TMPDIR="$ROOT/.cache/tmp"
export XDG_CACHE_HOME="$ROOT/.cache" NUMBA_CACHE_DIR="$ROOT/.cache/numba" MPLCONFIGDIR="$ROOT/.cache/mpl" TORCH_HOME="$ROOT/.cache/torch"
export HF_HUB_DISABLE_TELEMETRY=1 HF_HUB_DISABLE_IMPLICIT_TOKEN=1 HF_HUB_DISABLE_XET=1 GRADIO_ANALYTICS_ENABLED=False
export TOKENIZERS_PARALLELISM=false OMP_NUM_THREADS=3 PYTHONDONTWRITEBYTECODE=1 PYTORCH_ENABLE_MPS_FALLBACK=0
export PATH="/opt/homebrew/bin:$PATH"
mkdir -p "$TMPDIR" "$HF_HOME"
[ -f "$ROOT/.venv/bin/activate" ] && . "$ROOT/.venv/bin/activate"
true
