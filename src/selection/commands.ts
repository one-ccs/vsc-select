import * as vscode from 'vscode';
import { nextBracketLevel, nextLevel, previousLevel, TextRange } from './levels';
import { Pair, scanPairs } from './scanner';
import { readSettings, SelectionSettings } from './settings';

// 文件不超过 fullScanLimit 时扫描整个文件，否则只扫描选区前后各 scanWindowChars 个字符
export function scanAround(text: string, selections: TextRange[], settings: SelectionSettings): Pair[] {
    if (text.length <= settings.fullScanLimit) {
        return scanPairs(text, settings);
    }
    const start = Math.max(0, Math.min(...selections.map(selection => selection.start)) - settings.scanWindowChars);
    const end = Math.min(text.length, Math.max(...selections.map(selection => selection.end)) + settings.scanWindowChars);
    const shift = (offset: number) => offset + start;
    return scanPairs(text.slice(start, end), settings).map(pair => ({
        start: shift(pair.start),
        end: shift(pair.end),
        contentStart: shift(pair.contentStart),
        contentEnd: shift(pair.contentEnd),
    }));
}

type LevelFinder = (pairs: Pair[], selection: TextRange) => TextRange | undefined;

// 移动各个选区，返回有没有选区移动了（没有上一级或下一级的选区保持不变）
function moveSelections(editor: vscode.TextEditor, find: LevelFinder): boolean {
    const { document, selections } = editor;
    const ranges = selections.map(selection => ({
        start: document.offsetAt(selection.start),
        end: document.offsetAt(selection.end),
    }));
    const pairs = scanAround(document.getText(), ranges, readSettings(document.languageId));
    const moved = ranges.map(range => find(pairs, range));
    editor.selections = moved.map((range, index) => {
        const target = range ?? ranges[index];
        return new vscode.Selection(document.positionAt(target.start), document.positionAt(target.end));
    });
    return moved.some(range => range !== undefined);
}

// 所有选区都没有可去的级别时才提示
export function expandSelection(includeBrackets: boolean): void {
    const editor = vscode.window.activeTextEditor;
    if (!editor) { return; }
    const moved = moveSelections(editor, includeBrackets ? nextBracketLevel : nextLevel);
    if (!moved) {
        vscode.window.showInformationMessage('未找到匹配的括号');
    }
}

export function shrinkSelection(): void {
    const editor = vscode.window.activeTextEditor;
    if (!editor) { return; }
    moveSelections(editor, previousLevel);
}
