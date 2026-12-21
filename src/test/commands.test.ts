import * as assert from 'assert';
import * as vscode from 'vscode';
import { Pair, scanPairs, ScanSettings } from '../selection/scanner';
import { expandSelection, scanAround, shrinkSelection } from '../selection/commands';
import { SelectionSettings } from '../selection/settings';

const scan: ScanSettings = {
	brackets: [['(', ')'], ['[', ']'], ['{', '}']],
	quotes: ['"""', "'''", '"', "'", '`'],
	escapeChar: '\\',
	lineComments: [],
	blockComments: [],
	commentsInStrings: false,
};

async function openEditor(text: string, language = 'plaintext'): Promise<vscode.TextEditor> {
	const document = await vscode.workspace.openTextDocument({ language, content: text });
	return vscode.window.showTextDocument(document);
}

function setCursor(editor: vscode.TextEditor, offset: number): void {
	const position = editor.document.positionAt(offset);
	editor.selection = new vscode.Selection(position, position);
}

function selectedTexts(editor: vscode.TextEditor): string[] {
	return editor.selections.map(selection => editor.document.getText(selection));
}

suite('选择命令', () => {
	test('扩选逐级向外，到最外层后不变', async () => {
		const editor = await openEditor('a = [foo(bar(x))]\nvar = "it\'s (y)"');
		setCursor(editor, 14);

		for (const step of ['x', '(x)', 'bar(x)', '(bar(x))', 'foo(bar(x))', '[foo(bar(x))]']) {
			expandSelection(false);
			assert.deepStrictEqual(selectedTexts(editor), [step]);
		}
		expandSelection(false);
		assert.deepStrictEqual(selectedTexts(editor), ['[foo(bar(x))]']);
	});

	test('多行文档里按文档偏移定位选区', async () => {
		const editor = await openEditor('a = [foo(bar(x))]\nx = foo(bar(y))');
		editor.selection = new vscode.Selection(1, 13, 1, 13);

		expandSelection(false);
		assert.deepStrictEqual(selectedTexts(editor), ['y']);
		expandSelection(true);
		assert.deepStrictEqual(selectedTexts(editor), ['(y)']);
	});

	test('缩选不依赖扩选历史', async () => {
		const editor = await openEditor('a = [foo(bar(x))]');
		editor.selection = new vscode.Selection(editor.document.positionAt(4), editor.document.positionAt(17));

		for (const step of ['foo(bar(x))', '(bar(x))', 'bar(x)', '(x)', 'x']) {
			shrinkSelection();
			assert.deepStrictEqual(selectedTexts(editor), [step]);
		}
		shrinkSelection();
		assert.deepStrictEqual(selectedTexts(editor), ['x']);
	});

	test('多个光标各自扩选', async () => {
		const editor = await openEditor('foo(a) bar(b)');
		const document = editor.document;
		editor.selections = [new vscode.Selection(document.positionAt(4), document.positionAt(4)), new vscode.Selection(document.positionAt(12), document.positionAt(12))];

		expandSelection(false);
		assert.deepStrictEqual(selectedTexts(editor), ['a', 'b']);
		expandSelection(false);
		assert.deepStrictEqual(selectedTexts(editor), ['(a)', '(b)']);
	});

	test('按语言识别行注释', async () => {
		const editor = await openEditor('foo(a, # (b\n c) + "d"', 'python');

		setCursor(editor, 4);
		expandSelection(false);
		assert.deepStrictEqual(selectedTexts(editor), ['a, # (b\n c']);
		expandSelection(false);
		assert.deepStrictEqual(selectedTexts(editor), ['(a, # (b\n c)']);

		setCursor(editor, 19);
		expandSelection(false);
		assert.deepStrictEqual(selectedTexts(editor), ['d']);
		expandSelection(false);
		assert.deepStrictEqual(selectedTexts(editor), ['"d"']);
	});

	test('识别块注释和行注释', async () => {
		const editor = await openEditor("foo(a, /* (b */ c) // it's (d", 'javascript');

		setCursor(editor, 11);
		for (const step of [' (b ', '/* (b */', 'a, /* (b */ c', '(a, /* (b */ c)']) {
			expandSelection(false);
			assert.deepStrictEqual(selectedTexts(editor), [step]);
		}

		setCursor(editor, 28);
		expandSelection(false);
		assert.deepStrictEqual(selectedTexts(editor), [" it's (d"]);
		expandSelection(false);
		assert.deepStrictEqual(selectedTexts(editor), ["// it's (d"]);
	});

	test('有语言条目时不用 * 的配置', async () => {
		// css 里 // 不是注释
		const editor = await openEditor('f(// c) /* (d */', 'css');

		setCursor(editor, 5);
		expandSelection(false);
		assert.deepStrictEqual(selectedTexts(editor), ['// c']);
		setCursor(editor, 12);
		expandSelection(false);
		assert.deepStrictEqual(selectedTexts(editor), [' (d ']);
	});

	test('字符串里的配对也能逐级选', async () => {
		const editor = await openEditor('q = "WHERE (a = 1)" + "http://x/a"');

		setCursor(editor, 13);
		for (const step of ['a = 1', '(a = 1)', 'WHERE (a = 1)', '"WHERE (a = 1)"']) {
			expandSelection(false);
			assert.deepStrictEqual(selectedTexts(editor), [step]);
		}

		editor.selection = new vscode.Selection(editor.document.positionAt(4), editor.document.positionAt(19));
		for (const step of ['WHERE (a = 1)', '(a = 1)', 'a = 1']) {
			shrinkSelection();
			assert.deepStrictEqual(selectedTexts(editor), [step]);
		}
	});

	test('字符串里默认不认注释，打开设置后才认', async function () {
		// 测试实例里写全局设置较慢
		this.timeout(10000);
		const editor = await openEditor('u = "http://x/a";', 'javascript');
		const config = vscode.workspace.getConfiguration('vsc-select');

		setCursor(editor, 13);
		expandSelection(false);
		assert.deepStrictEqual(selectedTexts(editor), ['http://x/a']);
		expandSelection(false);
		assert.deepStrictEqual(selectedTexts(editor), ['"http://x/a"']);

		await config.update('commentsInStrings', true, vscode.ConfigurationTarget.Global);
		try {
			setCursor(editor, 13);
			for (const step of ['x/a', '//x/a', 'http://x/a']) {
				expandSelection(false);
				assert.deepStrictEqual(selectedTexts(editor), [step]);
			}
		} finally {
			await config.update('commentsInStrings', undefined, vscode.ConfigurationTarget.Global);
		}
	});

	test('设置改完立即生效', async function () {
		// 测试实例里写全局设置较慢
		this.timeout(10000);
		const editor = await openEditor('s = "a \\" b"');
		const config = vscode.workspace.getConfiguration('vsc-select');

		setCursor(editor, 6);
		expandSelection(false);
		assert.deepStrictEqual(selectedTexts(editor), ['a \\" b']);

		await config.update('escapeChar', '', vscode.ConfigurationTarget.Global);
		try {
			setCursor(editor, 6);
			expandSelection(false);
			assert.deepStrictEqual(selectedTexts(editor), ['a \\']);
		} finally {
			await config.update('escapeChar', undefined, vscode.ConfigurationTarget.Global);
		}
	});

	test('文件超过 fullScanLimit 时只扫描选区前后的窗口，偏移换算回文档', () => {
		const text = `${' '.repeat(30)}foo("a(b", c)${' '.repeat(30)}`;
		const settings: SelectionSettings = { ...scan, fullScanLimit: text.length - 1, scanWindowChars: 20 };
		const cursor = { start: 38, end: 38 };

		const pairTexts = (pairs: Pair[]) => pairs.map(pair => text.slice(pair.start, pair.end));

		assert.deepStrictEqual(pairTexts(scanAround(text, [cursor], settings)), pairTexts(scanPairs(text, scan)));
		assert.deepStrictEqual(
			pairTexts(scanAround(text, [cursor], { ...settings, scanWindowChars: 5 })),
			['"a(b"', '("a(b", c)'],
		);

		// 字符串里的配对也换算回文档
		const balanced = 'foo("(a)", b)';
		const balancedPairs = scanAround(balanced, [{ start: 6, end: 6 }], { ...scan, fullScanLimit: 5, scanWindowChars: 10 });
		assert.deepStrictEqual(balancedPairs.map(pair => balanced.slice(pair.start, pair.end)), ['(a)', '"(a)"', '("(a)", b)']);
	});
});
