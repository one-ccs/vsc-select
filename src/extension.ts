import * as vscode from 'vscode';
import { disposeExplorerClipboard, registerExplorerClipboard } from './clipboard/explorerClipboard';
import { expandSelection, shrinkSelection } from './selection/commands';

export function activate(context: vscode.ExtensionContext) {
    context.subscriptions.push(
        vscode.commands.registerCommand('vsc-select.expand-select', () => expandSelection(false)),
        vscode.commands.registerCommand('vsc-select.shrink-select', () => shrinkSelection()),
        vscode.commands.registerCommand('vsc-select.expand-include-select', () => expandSelection(true)),
    );
    registerExplorerClipboard(context.subscriptions);
}

export function deactivate() {
    disposeExplorerClipboard();
}
