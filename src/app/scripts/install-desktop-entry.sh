#!/usr/bin/env bash
# Registers a user-level launcher + icon so GNOME/Wayland shows the app icon (alt-tab, dock).
set -euo pipefail
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ICON_DIR="$HOME/.local/share/icons/hicolor/512x512/apps"
APPS_DIR="$HOME/.local/share/applications"
mkdir -p "$ICON_DIR" "$APPS_DIR"
cp "$APP_DIR/assets/icon.png" "$ICON_DIR/3dmodelviewer.png"
cat > "$APPS_DIR/3dmodelviewer.desktop" <<DESK
[Desktop Entry]
Type=Application
Name=3D Model Viewer
Comment=View STL and G-code files
Exec=$APP_DIR/node_modules/.bin/electron $APP_DIR %f
Path=$APP_DIR
Icon=3dmodelviewer
Terminal=false
Categories=Graphics;3DGraphics;Viewer;
StartupWMClass=3dmodelviewer
MimeType=model/stl;application/sla;text/x-gcode;
DESK
update-desktop-database "$APPS_DIR" 2>/dev/null || true
gtk-update-icon-cache -q -t "$HOME/.local/share/icons/hicolor" 2>/dev/null || true
echo "Installed launcher and icon."
