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

Every push to `main` is also built by GitHub Actions, and the RPM is attached to the run as an artifact.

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
