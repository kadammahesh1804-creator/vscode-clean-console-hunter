# Clean Console & TODO Hunter (Free VS Code Extension)

A **100% free, zero-dependency** VS Code extension that catches leftover `console.log` / `debugger;` statements and summarizes `TODO` / `FIXME` / `HACK` / `NOTE` comments before you commit.

## Features

- **Live Editor Highlighting & Status Bar Badge:** Flags active `console.*` and `debugger;` lines with subtle amber highlighting and a live `Logs: X | TODO: Y` badge in the status bar.
- **Scan Current File (`Ctrl+Alt+C` / `Cmd+Alt+C`):** Opens a clean line-indexed report in the Output panel.
- **Safe One-Click Removal:** Strips single-line `console.log`, `console.debug`, `console.info`, and `debugger;` statements while preserving `console.warn` and `console.error` unless enabled in settings.
- **Non-Destructive Comment Mode:** Comments out matching debug logs with `// ` instead of deleting them.
- **Zero bloat:** Pure Vanilla JavaScript, zero `node_modules`, instant load on 4GB RAM PCs.

## Run Locally (Zero Install)

1. Open this folder in **VS Code**.
2. Press **`F5`** to launch the Extension Development Host.
3. Open any JS/TS/HTML/JSX/Vue/Svelte file and press **`Ctrl+Alt+C`**.

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| `cleanConsoleHunter.highlightInEditor` | `true` | Highlight debug statements inline |
| `cleanConsoleHunter.includeWarn` | `false` | Include `console.warn` in cleanup |
| `cleanConsoleHunter.includeError` | `false` | Include `console.error` in cleanup |

## License

MIT — Built by [Mahesh Kadam](https://github.com/kadammahesh1804-creator).
