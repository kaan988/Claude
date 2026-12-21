#!/bin/bash
# sheet.sh OUT COLS WIDTH -> contact sheet of frames/still_*
cd "$(dirname "$0")"; mkdir -p out; n=$(ls frames/still_*.jpg | wc -l); r=$(( (n+$2-1)/$2 ))
ffmpeg -v error -y -pattern_type glob -i 'frames/still_*.jpg' -vf "scale=$3:-1,tile=$2x$r:padding=6" -frames:v 1 -q:v 3 out/$1.jpg
