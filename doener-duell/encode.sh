#!/bin/bash
# Bild + Ton: out/doener-duell-hq.mp4 (voll) und web/doener-duell.mp4 (< 32 MiB, fuer die Seite)
set -e; cd "$(dirname "$0")"; mkdir -p out web
C="-pix_fmt yuv420p -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709"
S="out_range=tv:out_color_matrix=bt709"
IN="-v error -y -framerate 30 -i frames/f_%05d.jpg"
ffmpeg $IN -i audio/mix.m4a -map 0:v -map 1:a -c:v libx264 -preset fast -crf 20 -maxrate 9M -bufsize 18M $C -vf "scale=$S" -g 60 -c:a copy -movflags +faststart out/doener-duell-hq.mp4
W="-c:v libx264 -preset medium -b:v 1950k -maxrate 5M -bufsize 10M $C -vf scale=864:1536:flags=lanczos:$S -g 60 -passlogfile out/2p"
ffmpeg $IN $W -pass 1 -an -f null /dev/null
ffmpeg $IN -i audio/mix.m4a -map 0:v -map 1:a $W -pass 2 -c:a aac -b:a 160k -movflags +faststart web/doener-duell.mp4
echo ENCODED
