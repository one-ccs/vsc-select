import * as assert from 'assert';
import { readFileSync } from 'fs';
import { join } from 'path';
import * as vscode from 'vscode';
import { buildFileDropList, parseFileDropList } from '../clipboard/fileDrop';
import { toUrisFromCopiedPaths } from '../clipboard/explorerClipboard';

suite('复制文件到系统剪贴板', () => {
	test('快捷键绑定的本扩展命令都已注册', async () => {
		const pkg = JSON.parse(readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8')) as { contributes: { keybindings: Array<{ command: string; when?: string }> } };
		const bound = [...new Set(pkg.contributes.keybindings.map(binding => binding.command).filter(command => command.startsWith('vsc-select.')))];
		const registered = new Set(await vscode.commands.getCommands(true));

		assert.deepStrictEqual(bound, ['vsc-select.expand-select', 'vsc-select.shrink-select', 'vsc-select.expand-include-select', 'vsc-select.copy-to-system-clipboard']);
		assert.deepStrictEqual(bound.filter(command => !registered.has(command)), []);
	});

	test('复制快捷键在输入框里不接管，重命名时 Ctrl+C 仍是复制文字', () => {
		const pkg = JSON.parse(readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8')) as { contributes: { keybindings: Array<{ command: string; when?: string }> } };
		const copy = pkg.contributes.keybindings.find(binding => binding.command === 'vsc-select.copy-to-system-clipboard');

		assert.ok(/(^| && )!inputFocus( && |$)/.test(copy?.when ?? ''));
	});
	test('文件列表以宽字符格式写入，并以两个空字符收尾', () => {
		const data = buildFileDropList(['D:\\a.txt', 'D:\\b.txt']);

		assert.strictEqual(data.readUInt32LE(0), 20);
		assert.strictEqual(data.readUInt32LE(16), 1);
		assert.strictEqual(data.subarray(20).toString('utf16le'), 'D:\\a.txt\0D:\\b.txt\0\0');
	});

	test('单个文件也以两个空字符收尾', () => {
		assert.strictEqual(buildFileDropList(['D:\\a.txt']).subarray(20).toString('utf16le'), 'D:\\a.txt\0\0');
	});

	test('能从文件列表数据里解析出路径', () => {
		assert.deepStrictEqual(parseFileDropList(buildFileDropList(['D:\\a.txt', 'D:\\b.txt'])), ['D:\\a.txt', 'D:\\b.txt']);
	});

	test('数据过短或不是宽字符格式时解析为空列表', () => {
		assert.deepStrictEqual(parseFileDropList(Buffer.alloc(10)), []);
		assert.deepStrictEqual(parseFileDropList(buildFileDropList(['D:\\a.txt']).fill(0, 16, 20)), []);
	});

	test('多选路径按换行拆分，不残留 \\r', () => {
		const uris = toUrisFromCopiedPaths('a.txt\r\nb.txt');

		assert.deepStrictEqual(uris.map(uri => uri.path), ['/a.txt', '/b.txt']);
	});

	test('没有选中项时得到空列表', () => {
		assert.deepStrictEqual(toUrisFromCopiedPaths(''), []);
	});
});
