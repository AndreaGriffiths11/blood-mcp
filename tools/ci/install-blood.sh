#!/usr/bin/env sh
# Installs the Blood toolchain for CI without any unpinned `curl | sh`.
#
#   BLOOD_VERSION=0.0.19 BLOOD_SHA256=<archive sha256 for this OS/arch> tools/ci/install-blood.sh
#   BLOOD_VERSION=latest tools/ci/install-blood.sh
#
# The installer script itself is fetched at a pinned commit and checked against a pinned
# SHA-256 before it runs. The release archive is downloaded separately, checked against the
# release's SHA256SUMS.txt by the installer, and, when BLOOD_SHA256 is set, against that
# value too, so a replaced release asset cannot pass.
set -eu

repo=${BLOOD_REPO:-anomalyco/blood}
version=${BLOOD_VERSION:-latest}
sha=${BLOOD_SHA256:-}
installer_ref=${BLOOD_INSTALLER_REF:-c78e1de57bf688b7d3f16e3ecb9aac41b0eecced}
installer_sha=${BLOOD_INSTALLER_SHA256:-0dce41c70f6199815107d57351985329426fdce5d6db74305d34145e51ed1f78}

arch=$(uname -m)
case "$arch" in
  x86_64) asset_arch=x86_64 ;;
  aarch64|arm64) asset_arch=arm64 ;;
  *) echo "unsupported architecture: $arch" >&2; exit 1 ;;
esac
case "$(uname -s)" in
  Linux) os=linux ;;
  Darwin) os=macos ;;
  *) echo "unsupported OS: $(uname -s)" >&2; exit 1 ;;
esac

# macOS ships shasum, not sha256sum.
checksum() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum -c - >/dev/null; else shasum -a 256 -c - >/dev/null; fi
}

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

curl -fsSL "https://raw.githubusercontent.com/$repo/$installer_ref/tools/install/install.sh" -o "$work/install.sh"
echo "$installer_sha  $work/install.sh" | checksum

if [ "$version" = latest ]; then
  version=$(curl -fsSL "https://api.github.com/repos/$repo/releases/latest" | sed -n 's/^  "tag_name": "v\(.*\)",$/\1/p')
  [ -n "$version" ] || { echo "could not resolve the latest release" >&2; exit 1; }
  echo "latest Blood release: $version"
fi

base="https://github.com/$repo/releases/download/v$version"
archive="blood-$version-$os-$asset_arch.tar.gz"
curl -fsSL "$base/$archive" -o "$work/$archive"
curl -fsSL "$base/SHA256SUMS.txt" -o "$work/SHA256SUMS.txt"
if [ -n "$sha" ]; then
  echo "$sha  $work/$archive" | checksum
fi

sh "$work/install.sh" --version "$version" --archive "$work/$archive" --checksums "$work/SHA256SUMS.txt"
"$HOME/.blood/bin/blood" --version
if [ -n "${GITHUB_PATH:-}" ]; then
  echo "$HOME/.blood/bin" >> "$GITHUB_PATH"
fi
