#!/usr/bin/env bash
# Installs find_nemo as a systemd *user* service: it starts at login and keeps scraping while the laptop is on.
set -euo pipefail
DIR="$(cd "$(dirname "$0")/.." && pwd)"
NODE="$(command -v node)"
[ -n "$NODE" ] || { echo "node not found in PATH"; exit 1; }
mkdir -p "$HOME/.config/systemd/user" "$HOME/.local/share/applications"
sed -e "s|__DIR__|$DIR|g" -e "s|__NODE__|$NODE|g" "$DIR/scripts/find-nemo.service" > "$HOME/.config/systemd/user/find-nemo.service"
cat > "$HOME/.local/share/applications/find-nemo.desktop" <<DESK
[Desktop Entry]
Type=Application
Name=Find Nemo
Comment=AI/ML + Robotics career database
Exec=xdg-open http://localhost:8787
Icon=applications-science
Terminal=false
Categories=Office;Education;
DESK
systemctl --user daemon-reload
systemctl --user enable --now find-nemo.service
echo "Installed. Open http://localhost:8787 (or 'Find Nemo' in the app menu)."
echo "Status: systemctl --user status find-nemo   Logs: journalctl --user -u find-nemo -f"
