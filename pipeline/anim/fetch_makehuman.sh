#!/bin/sh
# MakeHuman's base mesh, macro targets and default rig weights (all CC0) for player_hd.py:
#   sh pipeline/anim/fetch_makehuman.sh /tmp/mh   ->   /tmp/mh/makehuman/data
set -e
dir=${1:-/tmp/mh}
git clone --depth 1 --filter=blob:none --sparse https://github.com/makehumancommunity/makehuman.git "$dir"
cd "$dir"
git sparse-checkout set makehuman/data/3dobjs makehuman/data/rigs makehuman/data/targets/macrodetails
