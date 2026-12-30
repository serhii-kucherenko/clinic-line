#!/bin/bash
# Four workers, one core each. A worker starts afresh every 10 recordings, so its memory can't grow, and goes on where it stopped.
HERE=$(cd "$(dirname "$0")" && pwd); export HERE; cd "${BENCH:?the folder with models/, raw/ and m/}"
# The 229 new recordings: IDS=held.json OUT=held QUEUE=queue-new.txt bash queue.sh
export OUT="${OUT:-out}"; mkdir -p "$OUT"
while read -r e how line n; do for p in 0 1 2 3; do echo "$e $how $line $n $p"; done; done < "$HERE/${QUEUE:-queue.txt}" |
  xargs -P 4 -L 1 bash -c 'for try in $(seq 1 14); do FEW=10 THREADS=1 PART=$4 OF=4 python3 "$HERE/hear.py" $0 $1 $2 $3 >> "$OUT/log.txt" 2>&1 && exit 0; done; echo "GAVE UP $0 $1 $2 $4" >> "$OUT/log.txt"; exit 0'
echo finished >> "$OUT/log.txt"
