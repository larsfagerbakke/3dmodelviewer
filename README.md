# 3D Model Viewer

A small, dark-themed desktop viewer for 3D files, built with Electron and Three.js.

![icon](src/app/assets/icon.png)

## Features

- **STL** (binary and ASCII): rotate, pan, zoom, wireframe toggle, triangle count.
- **G-code**: layer slider, single-layer mode, optional travel moves, and a play button
  that animates the print from the first layer to the last.
- Open via **File → Open…** (Ctrl+O), the **Open…** button, drag and drop, or a command-line path.
- Reset view with Ctrl+R.

## Controls

| Action | Input |
| --- | --- |
| Rotate | Left-drag |
| Pan | Right-drag |
| Zoom | Mouse wheel or middle-drag |
| Step layers (G-code) | Up / Down arrow keys or the slider |

## Run from source

Requires Node.js 20+.

```bash
cd src/app
npm install
npm start                       # empty viewer
npm start -- path/to/model.stl  # open a file directly
```

On GNOME/Wayland the alt-tab icon comes from a launcher file. For a development setup run:

```bash
npm run install-desktop
```

This writes a `.desktop` entry and icon under `~/.local/share`.

## Build a Fedora package

```bash
cd src/app
npm run dist:rpm   # output in src/app/dist/
```

Building needs `rpm-build` and `libxcrypt-compat` (used by the bundled `fpm`):

```bash
sudo dnf install rpm-build libxcrypt-compat
```

## Versioning and releases

Versions are `X.Y` (the first release is **1.0**). CI is the only thing that sets them, from git tags `vX.Y`:

- Every push or merge to `main` that changes something under `src/app/` builds the RPM and publishes a GitHub release
  named **3D Model Viewer X.Y** with tag `vX.Y`. **Y is increased by one** each time.
- To increase **X** (which resets Y to 0), put `[major]` in the commit message
  (for a squash merge, in the PR title), or run the workflow manually and choose `major`.

The RPM's package version is `X.Y.0` because RPM and npm expect three parts.
The `version` in `package.json` is a placeholder that CI overrides.

## Project layout

```
src/app/
  main.js        Electron main process (window, menu, file dialog)
  preload.js     Safe bridge between main and renderer
  renderer/      UI, Three.js scene, STL and G-code handling
  assets/        App icon
```

## Limitations

- G-code arcs (G2/G3) are drawn as straight lines.
- G-code lines are thin and do not show real extrusion width.

## License

[MIT](LICENSE)
