#!/usr/bin/env bash
set -euo pipefail
systemctl --user disable --now find-nemo.service || true
rm -f "$HOME/.config/systemd/user/find-nemo.service" "$HOME/.local/share/applications/find-nemo.desktop"
systemctl --user daemon-reload
echo "find_nemo service removed (data/ is kept)."
