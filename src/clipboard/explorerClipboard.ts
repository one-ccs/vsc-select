import * as vscode from 'vscode';

const SECTION = 'vsc-select';
const COPY_SETTING = 'copyFileToSystemClipboard';
const PASTE_SETTING = 'pasteFromSystemClipboard';
// 原生 Ctrl+V 会让浏览器默认行为放行，剪贴板同时带文件格式时会触发两次粘贴，
// 用这个上下文键让 Ctrl+V 改走不拦截的单次粘贴
const FILE_LIST_CONTEXT_KEY = 'vsc-select.clipboardHasFileList';
const OVERRIDE_COMMAND = 'filesExplorer.copy';
const CANCEL_CUT_COMMAND = 'filesExplorer.cancelCut';
// 快捷键调用不带参数，借“复制路径”命令间接拿到选中项
const COPY_PATH_COMMAND = 'copyFilePath';

type WindowsClipboard = typeof import('../clipboard/windowsClipboard');
let windowsClipboard: WindowsClipboard | undefined;
let override: vscode.Disposable | undefined;

function isSupported(setting: string): boolean {
    return process.platform === 'win32' && !!vscode.workspace.getConfiguration(SECTION).get<boolean>(setting);
}

// 非 Windows 不加载原生模块
function getWindowsClipboard(): WindowsClipboard {
    windowsClipboard ??= (require('../clipboard/windowsClipboard') as WindowsClipboard);
    return windowsClipboard;
}

function setFileListContext(hasFileList: boolean): void {
    vscode.commands.executeCommand('setContext', FILE_LIST_CONTEXT_KEY, hasFileList).then(undefined, () => undefined);
}

// 复制路径命令用 \r\n 连接多选的路径
export function toUrisFromCopiedPaths(text: string): vscode.Uri[] {
    return text ? text.split(/\r?\n/).map(path => vscode.Uri.file(path)) : [];
}

// 等同原生复制：清除之前的剪切状态
async function copyToClipboards(uris: vscode.Uri[]): Promise<void> {
    await vscode.commands.executeCommand(CANCEL_CUT_COMMAND);
    const localUris = uris.filter(uri => uri.scheme === 'file');
    await getWindowsClipboard().writeFileList(localUris.map(uri => uri.fsPath), uris.map(uri => uri.toString()).join('\n'));
    setFileListContext(true);
}

function showFailure(error: unknown): void {
    vscode.window.showErrorMessage(`VSC Select：复制文件到系统剪贴板失败：${error instanceof Error ? error.message : error}`);
}

function selectedUris(args: unknown[]): vscode.Uri[] {
    const [uri, uris] = args as [vscode.Uri | undefined, vscode.Uri[] | undefined];
    return Array.isArray(uris) ? uris : uri instanceof vscode.Uri ? [uri] : [];
}

async function copyFromMenu(...args: unknown[]): Promise<void> {
    const uris = selectedUris(args);
    if (uris.length === 0) {
        return;
    }
    try {
        await copyToClipboards(uris);
    } catch (error) {
        showFailure(error);
    }
}

async function copyFromKeybinding(): Promise<void> {
    // 设置未开启或不支持的平台没有覆盖内置命令，走原生复制
    if (!override) {
        await vscode.commands.executeCommand(OVERRIDE_COMMAND);
        return;
    }
    try {
        await vscode.commands.executeCommand(COPY_PATH_COMMAND);
        const uris = toUrisFromCopiedPaths(await vscode.env.clipboard.readText());
        if (uris.length > 0) {
            await copyToClipboards(uris);
        }
    } catch (error) {
        showFailure(error);
    }
}

function applyCopySetting(): void {
    const enabled = isSupported(COPY_SETTING);
    if (enabled === !!override) {
        return;
    }
    override?.dispose();
    override = undefined;
    if (enabled) {
        override = vscode.commands.registerCommand(OVERRIDE_COMMAND, copyFromMenu);
    }
}

// 窗口获得焦点时剪贴板才可能刚被别的程序改过，此时补写并同步上下文键
async function syncFileList(): Promise<void> {
    if (process.platform !== 'win32') {
        return;
    }
    const pasteEnabled = isSupported(PASTE_SETTING);
    if (!pasteEnabled && !override) {
        setFileListContext(false);
        return;
    }
    try {
        setFileListContext(await getWindowsClipboard().syncFileList(pasteEnabled, path => vscode.Uri.file(path).toString()));
    } catch {
        // 剪贴板被占用等失败时右键“粘贴”保持原生的不可用状态
        setFileListContext(false);
    }
}

export function registerExplorerClipboard(subscriptions: vscode.Disposable[]): void {
    subscriptions.push(
        vscode.commands.registerCommand('vsc-select.copy-to-system-clipboard', copyFromKeybinding),
        vscode.workspace.onDidChangeConfiguration(event => {
            if (event.affectsConfiguration(`${SECTION}.${COPY_SETTING}`)) {
                applyCopySetting();
            }
            if (event.affectsConfiguration(`${SECTION}.${COPY_SETTING}`) || event.affectsConfiguration(`${SECTION}.${PASTE_SETTING}`)) {
                void syncFileList();
            }
        }),
        vscode.window.onDidChangeWindowState(state => {
            if (state.focused) {
                void syncFileList();
            }
        }),
    );
    applyCopySetting();
    void syncFileList();
}

export function disposeExplorerClipboard(): void {
    override?.dispose();
    override = undefined;
}
