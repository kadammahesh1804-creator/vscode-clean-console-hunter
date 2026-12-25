'use strict';

const vscode = require('vscode');

const SUPPORTED_LANGS = new Set([
  'javascript',
  'javascriptreact',
  'typescript',
  'typescriptreact',
  'html',
  'vue',
  'svelte'
]);

const TODO_RE = /\b(TODO|FIXME|HACK|NOTE)\s*:?\s*(.*)$/i;
const ALL_CONSOLE_RE = /\bconsole\.(log|debug|info|warn|error)\s*\(|\bdebugger\s*;?/;

function getRemovalMethods() {
  const cfg = vscode.workspace.getConfiguration('cleanConsoleHunter');
  const methods = ['log', 'debug', 'info'];
  if (cfg.get('includeWarn', false)) methods.push('warn');
  if (cfg.get('includeError', false)) methods.push('error');
  return methods;
}

function isCommentedLine(trimmed) {
  return trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*');
}

function buildLineRegex(methods) {
  const list = methods.join('|');
  return new RegExp(`^\\s*(?:console\\.(?:${list})\\s*\\([^\\r\\n]*\\)\\s*;?|debugger\\s*;?)\\s*$`);
}

function scanDocument(doc) {
  const logs = [];
  const todos = [];
  for (let i = 0; i < doc.lineCount; i++) {
    const line = doc.lineAt(i);
    const trimmed = line.text.trim();

    const todoMatch = trimmed.match(TODO_RE);
    if (todoMatch && (trimmed.includes('//') || trimmed.includes('/*') || trimmed.includes('<!--') || trimmed.includes('*'))) {
      todos.push({
        line: i,
        tag: todoMatch[1].toUpperCase(),
        text: (todoMatch[2] || '').replace(/-->|\*\//g, '').trim()
      });
    }

    if (!isCommentedLine(trimmed) && ALL_CONSOLE_RE.test(trimmed)) {
      logs.push({ line: i, range: line.range, text: trimmed });
    }
  }
  return { logs, todos };
}

let decorationType;
let statusBarItem;
let outputChannel;

function refreshDecorationsAndStatus() {
  const editor = vscode.window.activeTextEditor;
  if (!editor || !SUPPORTED_LANGS.has(editor.document.languageId)) {
    if (statusBarItem) statusBarItem.hide();
    return;
  }

  const { logs, todos } = scanDocument(editor.document);
  const cfg = vscode.workspace.getConfiguration('cleanConsoleHunter');

  if (cfg.get('highlightInEditor', true) && decorationType) {
    editor.setDecorations(
      decorationType,
      logs.map((item) => ({
        range: item.range,
        hoverMessage: 'Debug statement detected by Clean Console Hunter'
      }))
    );
  } else if (decorationType) {
    editor.setDecorations(decorationType, []);
  }

  if (statusBarItem) {
    const icon = logs.length > 0 ? '$(warning)' : '$(check)';
    statusBarItem.text = `${icon} Logs: ${logs.length} | TODO: ${todos.length}`;
    statusBarItem.tooltip = 'Click to scan debug logs and TODO comments in this file';
    statusBarItem.backgroundColor = logs.length > 0
      ? new vscode.ThemeColor('statusBarItem.warningBackground')
      : undefined;
    statusBarItem.show();
  }
}

function showReport(doc, logs, todos) {
  outputChannel.clear();
  outputChannel.appendLine(`Clean Console & TODO Report — ${doc.fileName}`);
  outputChannel.appendLine('--------------------------------------------------');
  outputChannel.appendLine(`Debug statements (${logs.length}):`);
  if (logs.length === 0) {
    outputChannel.appendLine('  ✓ Clean — no active console.* or debugger statements found.');
  } else {
    for (const item of logs) {
      outputChannel.appendLine(`  Line ${String(item.line + 1).padStart(4)}: ${item.text}`);
    }
  }
  outputChannel.appendLine('');
  outputChannel.appendLine(`TODO / FIXME / HACK / NOTE (${todos.length}):`);
  if (todos.length === 0) {
    outputChannel.appendLine('  (none found)');
  } else {
    for (const item of todos) {
      outputChannel.appendLine(`  Line ${String(item.line + 1).padStart(4)} [${item.tag}]: ${item.text}`);
    }
  }
  outputChannel.show(true);
}

function activate(context) {
  outputChannel = vscode.window.createOutputChannel('Clean Console Hunter');
  decorationType = vscode.window.createTextEditorDecorationType({
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    border: '0 0 0 2px rgba(245, 158, 11, 0.85)',
    borderStyle: 'solid',
    isWholeLine: true
  });

  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 99);
  statusBarItem.command = 'cleanConsoleHunter.scanFile';
  context.subscriptions.push(outputChannel, decorationType, statusBarItem);

  context.subscriptions.push(
    vscode.commands.registerCommand('cleanConsoleHunter.scanFile', () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return vscode.window.showWarningMessage('Open a file first to scan.');
      const { logs, todos } = scanDocument(editor.document);
      refreshDecorationsAndStatus();
      showReport(editor.document, logs, todos);
    }),

    vscode.commands.registerCommand('cleanConsoleHunter.removeLogs', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return vscode.window.showWarningMessage('Open a file first.');
      const lineRe = buildLineRegex(getRemovalMethods());
      const doc = editor.document;
      const ranges = [];

      for (let i = 0; i < doc.lineCount; i++) {
        const line = doc.lineAt(i);
        if (!isCommentedLine(line.text.trim()) && lineRe.test(line.text)) {
          ranges.push(line.rangeIncludingLineBreak);
        }
      }

      if (ranges.length === 0) {
        vscode.window.showInformationMessage('Console Hunter: No single-line debug statements matched for removal.');
        return;
      }

      const edit = new vscode.WorkspaceEdit();
      for (let i = ranges.length - 1; i >= 0; i--) {
        edit.delete(doc.uri, ranges[i]);
      }
      await vscode.workspace.applyEdit(edit);
      vscode.window.showInformationMessage(`Console Hunter: Removed ${ranges.length} debug statement(s).`);
      refreshDecorationsAndStatus();
    }),

    vscode.commands.registerCommand('cleanConsoleHunter.commentLogs', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return vscode.window.showWarningMessage('Open a file first.');
      const lineRe = buildLineRegex(getRemovalMethods());
      const doc = editor.document;
      const targets = [];

      for (let i = 0; i < doc.lineCount; i++) {
        const line = doc.lineAt(i);
        if (!isCommentedLine(line.text.trim()) && lineRe.test(line.text)) {
          targets.push(line);
        }
      }

      if (targets.length === 0) {
        vscode.window.showInformationMessage('Console Hunter: No matching debug statements to comment out.');
        return;
      }

      const edit = new vscode.WorkspaceEdit();
      for (let i = targets.length - 1; i >= 0; i--) {
        const line = targets[i];
        const indentIdx = line.firstNonWhitespaceCharacterIndex;
        edit.insert(doc.uri, new vscode.Position(line.lineNumber, indentIdx), '// ');
      }
      await vscode.workspace.applyEdit(edit);
      vscode.window.showInformationMessage(`Console Hunter: Commented out ${targets.length} debug statement(s).`);
      refreshDecorationsAndStatus();
    }),

    vscode.commands.registerCommand('cleanConsoleHunter.showTodos', () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return vscode.window.showWarningMessage('Open a file first.');
      const { logs, todos } = scanDocument(editor.document);
      showReport(editor.document, logs, todos);
    }),

    vscode.window.onDidChangeActiveTextEditor(refreshDecorationsAndStatus),
    vscode.workspace.onDidChangeTextDocument((event) => {
      if (vscode.window.activeTextEditor && event.document === vscode.window.activeTextEditor.document) {
        refreshDecorationsAndStatus();
      }
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('cleanConsoleHunter')) refreshDecorationsAndStatus();
    })
  );

  refreshDecorationsAndStatus();
}

function deactivate() {}

module.exports = { activate, deactivate };
