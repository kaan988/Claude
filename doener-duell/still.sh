#!/bin/bash
# still.sh PAGE t1,t2,...  [outsheet cols]
cd "$(dirname "$0")"; PY=dl/vp/bin/python; [ -x $PY ] || PY=python3
rm -f frames/still_*; $PY ../.claude/skills/doc-explainer-video/scripts/render.py . stills --page $1 --times $2 --chromium /opt/pw-browsers/chromium --quality .9 2>&1 | grep -v "GPU stall\|^WebGL" 
