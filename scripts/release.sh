#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
umask 077
target=${1:-dist/linux-v2}
if [ -e "$target" ]; then echo "Choose a fresh output directory" >&2; exit 1; fi
test -s frontend/dist/index.html
test -x .local/mongod
echo '4bebd8cb4cfe06b256f6bd7dd574c9c925d618e8e4f4f81d6dedb859fe46ac99  .local/mongod' | sha256sum -c -
mkdir -p "$target"
tmp=$(mktemp -d .local/freeze-XXXXXX)
export PYINSTALLER_CONFIG_DIR="$PWD/.local/freezer-cache"
PYTHONPATH="$PWD/.local/freezer:$PWD/backend" .venv/bin/python -m PyInstaller \
 --log-level WARN --onedir --name runtime --distpath "$target" --specpath "$tmp" --workpath "$tmp/work" \
 --collect-submodules uvicorn --collect-submodules pymongo --collect-submodules dns \
 --copy-metadata fastapi --copy-metadata mongomock scripts/frozen.py
out="$target/runtime"
mkdir -p "$out/.local" "$out/frontend" "$out/notices"
cp -R frontend/dist "$out/frontend/"
cp .local/mongod "$out/.local/"
cc -Wall -O2 scripts/window.c -o "$out/.local/buildcheck-window" $(pkg-config --cflags --libs webkit2gtk-4.1)
archive=mongodb-linux-x86_64-ubuntu2404-8.0.17
tar -xzf ".local/$archive.tgz" -C "$out/notices" --strip-components=1 "$archive/LICENSE-Community.txt" "$archive/THIRD-PARTY-NOTICES" "$archive/MPL-2"
cp README.md UPGRADE_PROGRESS.md RELEASE_CHECKLIST.md "$out/"
if [ -f ACCEPTANCE.md ]; then cp ACCEPTANCE.md "$out/"; fi
cat > "$out/BuildCheck" <<'LAUNCH'
#!/bin/sh
set -eu
dir=$(CDPATH='' cd -- "$(dirname "$0")" && pwd)
case "${1:-}" in backup|check|recover) exec "$dir/runtime" "$@" ;; esac
mode=--demo
if [ "${1:-}" = "--persistent" ]; then mode=--persistent; shift; fi
if [ "${1:-}" = "--browser" ]; then shift; exec "$dir/runtime" "$mode" "$@"; fi
exec "$dir/runtime" "$mode" --native "$@"
LAUNCH
chmod +x "$out/BuildCheck"
mv "$out" "$target/BuildCheck"
echo "Local release ready under $target/BuildCheck"
