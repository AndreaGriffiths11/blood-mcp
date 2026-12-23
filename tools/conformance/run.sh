#!/usr/bin/env sh
# Runs the official MCP conformance suite against the blood-mcp binary in both eras.
#
#   tools/conformance/run.sh [path/to/blood-mcp]
#
# Needs `npm ci` in this directory first. Exits non-zero on any check that fails and is
# not listed in baseline.yml, or on a baselined check that starts passing.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
bin=${1:-"$here/../../blood-mcp"}
bin=$(cd "$(dirname "$bin")" && pwd)/$(basename "$bin")
out=${CONFORMANCE_OUT:-"$here/results"}
rm -rf "$out"
mkdir -p "$out"

node "$here/bridge.mjs" --era modern --port 3000 -- "$bin" &
modern=$!
node "$here/bridge.mjs" --era legacy --port 3001 -- "$bin" &
legacy=$!
trap 'kill $modern $legacy 2>/dev/null || true' EXIT INT TERM
sleep 1

status=0
run() {
  era=$1; port=$2; version=$3; scenario=$4
  echo "=== $version $scenario"
  if ! (cd "$here" && npx conformance server --url "http://127.0.0.1:$port/mcp" \
        --spec-version "$version" --scenario "$scenario" \
        --expected-failures "$here/baseline.yml" -o "$out/$era"); then
    status=1
  fi
}

# Scenarios that exercise what this server implements: the base protocol, lifecycle in
# both eras, tools/list, and caching hints. Scenarios for prompts, resources, completion,
# logging, and the suite's diagnostic test_* tools do not apply to a tools-only server.
run modern 3000 2026-07-28 server-stateless
run modern 3000 2026-07-28 tools-list
run modern 3000 2026-07-28 caching
run legacy 3001 2025-11-25 server-initialize
run legacy 3001 2025-11-25 server-session-lifecycle
run legacy 3001 2025-11-25 ping
run legacy 3001 2025-11-25 tools-list

exit $status
