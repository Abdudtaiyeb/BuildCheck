#!/bin/sh
set -eu
mkdir -p .local/tmp
clip() {
    file=$1
    shift
    if [ ! -e ".local/$file.webm" ]; then
        ffmpeg -hide_banner -loglevel error "$@" -c:v libvpx ".local/$file.webm"
    fi
}
clip test -f lavfi -i testsrc2=duration=2:size=320x240:rate=10
clip blank -f lavfi -i color=black:size=320x240:rate=10:duration=1
clip marker -f lavfi -i color=black:size=320x240:rate=10:duration=2 -f lavfi -i color=lime:size=16x16:rate=10:duration=2 -filter_complex 'overlay=x=20+50*t:y=80'
