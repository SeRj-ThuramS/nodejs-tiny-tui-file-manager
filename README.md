# Dual-Pane Terminal File Manager

A lightweight, Midnight Commander-inspired dual-pane file manager for the terminal built with Node.js.

![Main program window](https://github.com/SeRj-ThuramS/nodejs-tiny-tui-file-manager/blob/master/images/1.png?raw=true "Main program window")


## Features

- **Dual-Pane Interface**: Browse two directories side-by-side (`process.cwd()` on the left and `os.homedir()` on the right by default).
- **File Operations**: Copy, move (with cross-device fallback), and delete files or directories recursively.
- **Directory History**: Remembers cursor and scroll positions when navigating back and forth between directories.
- **Flexible Sorting**: Sort files and folders by name, size, modification date, or type in ascending or descending order.
- **File Type Indicators**: Distinguishes directories (`/name`), executable files (`name*`), and symbolic links (`name@`).

## Prerequisites

- **Node.js** (v18 or higher recommended, with ES modules enabled in `package.json` via `"type": "module"`).

## Project Structure

```text
├── app.js               # Application entry point
└── src/
    ├── index.js         # Public module exports
    ├── FileManager.js   # Root dual-pane manager and global shortcuts
    ├── FilePanel.js     # Single directory panel, navigation, and sorting
    └── utils.js         # Formatting helpers (file sizes and timestamps)
```

## Getting Started

1. Ensure your project's `package.json` includes `"type": "module"`.
2. Start the file manager from the root directory:

```bash
node app.js
```

## Keyboard Shortcuts

### Navigation & View

| Key | Action |
| :--- | :--- |
| `Tab` | Switch focus between left and right panels |
| `Up` / `Down` | Move selection cursor up or down |
| `Enter` | Open selected directory |
| `Backspace` | Navigate to parent directory (`..`) |
| `R` | Refresh both panels |
| `Q` | Quit the application |

### File Operations

| Key | Action |
| :--- | :--- |
| `C` | Copy selected item to the opposite panel |
| `M` | Move selected item to the opposite panel |
| `D` | Prompt to delete selected item (`Y` to confirm, `N` or `Esc` to cancel) |

### Sorting

Pressing the same sort key twice toggles between ascending (`▲`) and descending (`▼`) order.

| Key | Sort By |
| :--- | :--- |
| `1` | Name (directories pinned to top) |
| `2` | File size |
| `3` | Last modified date |
| `4` | Entry type (`dir`, `file`, `link`) |
