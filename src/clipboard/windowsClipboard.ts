import { buildFileDropList, parseFileDropList } from './fileDrop';

// koffi 的类型定义只有 ESM 入口，这里只声明用到的部分
interface Koffi {
    load(name: string): { func(prototype: string): (...args: any[]) => any };
}

const koffi = require('koffi') as Koffi;

// VS Code 复制文件时写入剪贴板的私有格式，粘贴时只读这个格式
const VS_CODE_FILE_LIST_FORMAT = 'code/file-list';
const CF_HDROP = 15;
const GMEM_MOVABLE = 0x0002;
const OPEN_ATTEMPTS = 5;

const user32 = koffi.load('user32');
const kernel32 = koffi.load('kernel32');
// kernel32 不导出 CopyMemory，借用 ntdll 的同名实现
const moveMemory = koffi.load('ntdll').func('void RtlMoveMemory(void *dst, void *src, size_t size)');

const openClipboard = user32.func('int32 OpenClipboard(void *hwnd)');
const emptyClipboard = user32.func('int32 EmptyClipboard()');
const closeClipboard = user32.func('int32 CloseClipboard()');
const setClipboardData = user32.func('void *SetClipboardData(uint32 format, void *handle)');
const getClipboardData = user32.func('void *GetClipboardData(uint32 format)');
const isFormatAvailable = user32.func('int32 IsClipboardFormatAvailable(uint32 format)');
const fileListFormat = user32.func('uint32 RegisterClipboardFormatW(str16 name)')(VS_CODE_FILE_LIST_FORMAT);
const globalAlloc = kernel32.func('void *GlobalAlloc(uint32 flags, size_t size)');
const globalLock = kernel32.func('void *GlobalLock(void *handle)');
const globalUnlock = kernel32.func('int32 GlobalUnlock(void *handle)');
const globalSize = kernel32.func('size_t GlobalSize(void *handle)');

function setClipboard(format: number, data: Buffer): void {
    const handle = globalAlloc(GMEM_MOVABLE, data.length);
    if (!handle) {
        throw new Error('GlobalAlloc 失败');
    }
    const memory = globalLock(handle);
    if (!memory) {
        throw new Error('GlobalLock 失败');
    }
    // Buffer 可直接当指针参数传入
    moveMemory(memory, data, data.length);
    globalUnlock(handle);
    if (!setClipboardData(format, handle)) {
        throw new Error('SetClipboardData 失败');
    }
}

// 剪贴板被其他窗口占用时拿不到，稍等后重试
async function openClipboardWithRetry(): Promise<void> {
    for (let attempt = 0; !openClipboard(null); attempt++) {
        if (attempt >= OPEN_ATTEMPTS - 1) {
            throw new Error('剪贴板被其他程序占用');
        }
        await new Promise(resolve => setTimeout(resolve, 10 * (attempt + 1)));
    }
}

// 需要持有剪贴板的操作，结束后释放
async function withClipboard<T>(action: () => T): Promise<T> {
    await openClipboardWithRetry();
    try {
        return action();
    } finally {
        closeClipboard();
    }
}

// 读文件列表要和补写在同一次持有内完成，中途剪贴板不会被替换
function readFileDropPaths(handle: unknown): string[] {
    const data = Buffer.alloc(globalSize(handle));
    moveMemory(data, handle, data.length);
    return parseFileDropList(data);
}

export function writeFileList(paths: string[], uriList: string): Promise<void> {
    return withClipboard(() => {
        emptyClipboard();
        if (paths.length > 0) {
            setClipboard(CF_HDROP, buildFileDropList(paths));
        }
        setClipboard(fileListFormat, Buffer.from(uriList, 'utf8'));
    });
}

// 资源管理器复制的内容缺少 VS Code 的文件列表格式，补上后右键“粘贴”才可用
// 返回剪贴板里是否有 VS Code 的文件列表格式
export function syncFileList(augment: boolean, toUri: (path: string) => string): Promise<boolean> {
    return withClipboard(() => {
        if (augment && isFormatAvailable(CF_HDROP) && !isFormatAvailable(fileListFormat)) {
            const paths = readFileDropPaths(getClipboardData(CF_HDROP));
            if (paths.length > 0) {
                setClipboard(fileListFormat, Buffer.from(paths.map(toUri).join('\n'), 'utf8'));
            }
        }
        return !!isFormatAvailable(fileListFormat);
    });
}
