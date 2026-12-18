// DROPFILES 结构头 20 字节，其后是 UTF-16 路径列表
const DROPFILES_SIZE = 20;

export function buildFileDropList(paths: string[]): Buffer {
    // 每项以 \0 结尾，整体以连续两个 \0 收尾，少一个读取方就会越界
    const list = Buffer.from(paths.join('\0') + '\0\0', 'utf16le');
    const header = Buffer.alloc(DROPFILES_SIZE);
    header.writeUInt32LE(DROPFILES_SIZE, 0);
    header.writeUInt32LE(1, 16); // fWide：宽字符
    return Buffer.concat([header, list]);
}

export function parseFileDropList(data: Buffer): string[] {
    if (data.length < DROPFILES_SIZE || data.readUInt32LE(16) === 0) {
        return [];
    }
    // 资源管理器只写宽字符格式，其余不处理
    return data.subarray(data.readUInt32LE(0)).toString('utf16le').split('\0').filter(path => path !== '');
}
