import * as assert from 'assert';
import { scanPairs, ScanSettings } from '../selection/scanner';

const settings: ScanSettings = {
	brackets: [['(', ')'], ['[', ']'], ['{', '}']],
	quotes: ['"""', "'''", '"', "'", '`'],
	escapeChar: '\\',
	lineComments: [],
	blockComments: [],
	commentsInStrings: false,
};

// 扫描结果换成原文里的配对片段
function pairTexts(text: string, overrides: Partial<ScanSettings> = {}): string[] {
	return scanPairs(text, { ...settings, ...overrides }).map(pair => text.slice(pair.start, pair.end));
}

suite('扫描配对区间', () => {
	test('记录配对范围和内容范围', () => {
		assert.deepStrictEqual(scanPairs('a = [foo(bar(x))]', settings), [
			{ start: 12, end: 15, contentStart: 13, contentEnd: 14 },
			{ start: 8, end: 16, contentStart: 9, contentEnd: 15 },
			{ start: 4, end: 17, contentStart: 5, contentEnd: 16 },
		]);
	});

	test('字符串里的括号不是边界', () => {
		assert.deepStrictEqual(pairTexts('foo("a(b", c)'), ['"a(b"', '("a(b", c)']);
		assert.deepStrictEqual(pairTexts('foo(a, "b)c")'), ['"b)c"', '(a, "b)c")']);
		assert.deepStrictEqual(pairTexts('foo("it\'s (x")'), ['"it\'s (x"', '("it\'s (x")']);
	});

	test('字符串里的另一类引号不是边界', () => {
		assert.deepStrictEqual(pairTexts('s = "a \' b"'), ['"a \' b"']);
	});

	test('字符串里转义字符后的字符不参与结束判断', () => {
		assert.deepStrictEqual(pairTexts('s = "a \\" b"'), ['"a \\" b"']);
		assert.deepStrictEqual(pairTexts('s = \'a\\\'b\''), ['\'a\\\'b\'']);
		assert.deepStrictEqual(pairTexts('s = "a\\\\" + 1'), ['"a\\\\"']);
	});

	test('转义字符为空时不处理转义', () => {
		assert.deepStrictEqual(pairTexts('s = "a \\" b"', { escapeChar: '' }), ['"a \\"']);
	});

	test('单字符引号遇到换行仍未闭合时不产生区间', () => {
		assert.deepStrictEqual(pairTexts('a \' b(c)\nx = "y"'), ['"y"']);
		assert.deepStrictEqual(pairTexts('a "b(c)\r\nx = \'y\''), ['\'y\'']);
	});

	test('多字符引号可以跨行', () => {
		assert.deepStrictEqual(pairTexts('x = """a\n(b"""'), ['"""a\n(b"""']);
		assert.deepStrictEqual(pairTexts("x = '''a\n(b'''", { escapeChar: '' }), ["'''a\n(b'''"]);
	});

	test('同首字符的引号长的优先', () => {
		assert.deepStrictEqual(pairTexts('x = """a"""'), ['"""a"""']);
		assert.deepStrictEqual(pairTexts('x = "a"""'), ['"a"', '""']);
		assert.deepStrictEqual(pairTexts('x = """a"b"""'), ['"""a"b"""']);
	});

	test('落单的闭合括号和未闭合的括号不产生区间', () => {
		assert.deepStrictEqual(pairTexts('a) (b)'), ['(b)']);
		assert.deepStrictEqual(pairTexts('(a "b"'), ['"b"']);
	});

	test('落单的引号不产生区间', () => {
		assert.deepStrictEqual(pairTexts('a " b'), []);
		assert.deepStrictEqual(pairTexts('a """ b'), []);
	});

	test('不匹配的闭合括号不配对', () => {
		assert.deepStrictEqual(pairTexts('(a[0)'), []);
		assert.deepStrictEqual(pairTexts('[a(b]'), []);
	});

	test('按设置的符号匹配', () => {
		const custom: ScanSettings = { brackets: [['<', '>']], quotes: ['`'], escapeChar: '', lineComments: [], blockComments: [], commentsInStrings: false };
		assert.deepStrictEqual(pairTexts('(a) <b `c`> (d)', custom), ['`c`', '<b `c`>']);
	});

	test('多字符括号按符号配对', () => {
		assert.deepStrictEqual(scanPairs('<%ab%>', { ...settings, brackets: [['<%', '%>']] }), [
			{ start: 0, end: 6, contentStart: 2, contentEnd: 4 },
		]);
		assert.deepStrictEqual(scanPairs('${ab}', { ...settings, brackets: [['${', '}']] }), [
			{ start: 0, end: 5, contentStart: 2, contentEnd: 4 },
		]);
		assert.deepStrictEqual(pairTexts('x = <% a(b) %>', { brackets: [['<%', '%>'], ['(', ')']] }), ['(b)', '<% a(b) %>']);
	});

	test('符号同时是开始和闭合时，先按栈顶期待的闭合处理', () => {
		// 正反两个方向都配成括号时，> 既是闭合符号又是开始符号
		const brackets: ScanSettings['brackets'] = [['<', '>'], ['>', '<'], ['(', ')']];
		assert.deepStrictEqual(pairTexts("curl '<域名>/a' -H 'Bearer <token>'", { brackets }), ['<域名>', "'<域名>/a'", '<token>', "'Bearer <token>'"]);
		assert.deepStrictEqual(pairTexts('<a<b>>', { brackets }), ['<b>', '<a<b>>']);
		assert.deepStrictEqual(pairTexts('>(a)<', { brackets }), ['(a)', '>(a)<']);
	});

	test('括号同首字符时长的优先', () => {
		const brackets: ScanSettings['brackets'] = [['<', '>'], ['<%', '%>']];
		assert.deepStrictEqual(pairTexts('<a <%b%> c>', { brackets }), ['<%b%>', '<a <%b%> c>']);
		assert.deepStrictEqual(pairTexts('<x> a <% b %> c >', { brackets }), ['<x>', '<% b %>']);
	});

	test('相邻的闭合括号按栈顶期待的符号配对', () => {
		assert.deepStrictEqual(pairTexts('{"a":{"b":1}}', { brackets: [['{', '}'], ['{{', '}}']] }), ['"a"', '"b"', '{"b":1}', '{"a":{"b":1}}']);
	});

	test('行注释到行尾为止，里面的括号和引号不算边界', () => {
		const commented: Partial<ScanSettings> = { lineComments: ['//'] };
		assert.deepStrictEqual(pairTexts("// it's (a)\nx = 'b'", commented), ["// it's (a)", "'b'"]);
		assert.deepStrictEqual(pairTexts('foo(a, // c(b\n d)', commented), ['// c(b', '(a, // c(b\n d)']);
		assert.deepStrictEqual(pairTexts('// a\r\n// b', commented), ['// a', '// b']);
		assert.deepStrictEqual(scanPairs('// a', { ...settings, ...commented }), [
			{ start: 0, end: 4, contentStart: 2, contentEnd: 4 },
		]);
	});

	test('块注释可以跨行，里面的括号和引号不算边界', () => {
		const commented: Partial<ScanSettings> = { blockComments: [['/*', '*/']] };
		assert.deepStrictEqual(pairTexts('foo(a, /* (b */ c)', commented), ['/* (b */', '(a, /* (b */ c)']);
		assert.deepStrictEqual(pairTexts('/* a\n(b */ (c)', commented), ['/* a\n(b */', '(c)']);
		// 转义字符在块注释里不生效，遇到第一个结束符号就闭合
		assert.deepStrictEqual(pairTexts('/* a \\*/ b */ (c)', commented), ['/* a \\*/', '(c)']);
		assert.deepStrictEqual(pairTexts("/* \"a' */", commented), ["/* \"a' */"]);
	});

	test('没闭合的块注释不产生区间', () => {
		const both: Partial<ScanSettings> = { lineComments: ['//'], blockComments: [['/*', '*/']] };
		assert.deepStrictEqual(pairTexts('a /* b (c) (d)', { blockComments: [['/*', '*/']] }), []);
		assert.deepStrictEqual(pairTexts('a /* b (c) // x\n(d)', both), []);
		// 行注释里的块注释开始符号不生效
		assert.deepStrictEqual(pairTexts('a // /* b\n(c)', both), ['// /* b', '(c)']);
	});

	test('字符串的内容按代码再扫一遍，配对排在字符串前面', () => {
		assert.deepStrictEqual(pairTexts('q = "WHERE (a = 1)"'), ['(a = 1)', '"WHERE (a = 1)"']);
		assert.deepStrictEqual(scanPairs('"(a)"', settings), [
			{ start: 1, end: 4, contentStart: 2, contentEnd: 3 },
			{ start: 0, end: 5, contentStart: 1, contentEnd: 4 },
		]);
		// 字符串里的字符串会继续往下扫
		assert.deepStrictEqual(pairTexts("f('g(h[i])')"), ['[i]', '(h[i])', "'g(h[i])'", "('g(h[i])')"]);
	});

	test('字符串里的落单符号不影响外面', () => {
		assert.deepStrictEqual(pairTexts('("a(b", c) (d)'), ['"a(b"', '("a(b", c)', '(d)']);
		assert.deepStrictEqual(pairTexts("q = \"it's (x\" + f(y)"), ['"it\'s (x"', '(y)']);
		assert.deepStrictEqual(pairTexts("q = 'a \"b(c)'"), ["'a \"b(c)'"]);
	});

	test('字符串里默认不认注释符号', () => {
		assert.deepStrictEqual(pairTexts('u = "http://x/a"', { lineComments: ['//'] }), ['"http://x/a"']);
		assert.deepStrictEqual(pairTexts('m = "a /* b(c) */ d"', { blockComments: [['/*', '*/']] }), ['(c)', '"a /* b(c) */ d"']);
	});

	test('打开 commentsInStrings 后字符串里也认注释', () => {
		const commented: Partial<ScanSettings> = { lineComments: ['//'], blockComments: [['/*', '*/']], commentsInStrings: true };
		assert.deepStrictEqual(pairTexts('u = "http://x/a"', commented), ['//x/a', '"http://x/a"']);
		assert.deepStrictEqual(pairTexts('m = "a /* b(c) */ d"', commented), ['/* b(c) */', '"a /* b(c) */ d"']);
		// 行注释最多到字符串结尾，没闭合的块注释不产生区间
		assert.deepStrictEqual(pairTexts('q = "// n (x" // y', commented), ['// n (x', '"// n (x"', '// y']);
		assert.deepStrictEqual(pairTexts('q = "a /* b"', commented), ['"a /* b"']);
	});

	test('同首字符时块注释比行注释优先', () => {
		const lua: ScanSettings = { brackets: [], quotes: [], escapeChar: '', lineComments: ['--'], blockComments: [['--[[', ']]']], commentsInStrings: false };
		assert.deepStrictEqual(pairTexts('--[[x]] -- y', lua), ['--[[x]]', '-- y']);
	});

	test('空字符串的符号不参与匹配', () => {
		const withEmpty: Partial<ScanSettings> = { brackets: [['', ')'], ['(', ')']], quotes: ['', '"'], lineComments: [''], blockComments: [['', '*/'], ['/*', ''], ['/*', '*/']] };
		assert.deepStrictEqual(pairTexts('(/* a */ "b")', withEmpty), ['/* a */', '"b"', '(/* a */ "b")']);
	});
});
