import * as vscode from 'vscode';
import { ScanSettings } from './scanner';

export interface SelectionSettings extends ScanSettings {
    fullScanLimit: number;
    scanWindowChars: number;
}

interface CommentTokens {
    lineComments?: string[];
    blockComments?: [string, string][];
}

// 按语言取注释符号：有该语言的条目就用它，否则用 * 的条目
function commentTokens(languageId: string): CommentTokens {
    const comments = vscode.workspace.getConfiguration('vsc-select').get<Record<string, CommentTokens>>('comments', {});
    return comments[languageId] ?? comments['*'] ?? {};
}

// 每次调用时读取，设置改完立即生效
export function readSettings(languageId: string): SelectionSettings {
    const config = vscode.workspace.getConfiguration('vsc-select');
    const comments = commentTokens(languageId);
    return {
        brackets: config.get<[string, string][]>('brackets', []),
        quotes: config.get<string[]>('quotes', []),
        escapeChar: config.get<string>('escapeChar', ''),
        lineComments: comments.lineComments ?? [],
        blockComments: comments.blockComments ?? [],
        commentsInStrings: config.get<boolean>('commentsInStrings', false),
        fullScanLimit: config.get<number>('fullScanLimit', 1000000),
        scanWindowChars: config.get<number>('scanWindowChars', 200000),
    };
}
