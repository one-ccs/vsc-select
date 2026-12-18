import * as vscode from 'vscode';
import { ScanSettings } from './scanner';

export interface SelectionSettings extends ScanSettings {
    fullScanLimit: number;
    scanWindowChars: number;
}

// 每次调用时读取，设置改完立即生效
export function readSettings(): SelectionSettings {
    const config = vscode.workspace.getConfiguration('vsc-select');
    return {
        brackets: config.get<[string, string][]>('brackets', []),
        quotes: config.get<string[]>('quotes', []),
        escapeChar: config.get<string>('escapeChar', ''),
        fullScanLimit: config.get<number>('fullScanLimit', 1000000),
        scanWindowChars: config.get<number>('scanWindowChars', 200000),
    };
}
