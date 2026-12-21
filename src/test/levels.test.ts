import * as assert from 'assert';
import { Pair, scanPairs, ScanSettings } from '../selection/scanner';
import { nextLevel, nextBracketLevel, previousLevel, TextRange } from '../selection/levels';

const settings: ScanSettings = {
	brackets: [['(', ')'], ['[', ']'], ['{', '}']],
	quotes: ['"""', "'''", '"', "'", '`'],
	escapeChar: '\\',
	lineComments: [],
	blockComments: [],
	commentsInStrings: false,
};

// 连续调用取范围的函数，返回每一步选中的原文片段
function ladder(text: string, cursor: number, pick: (pairs: Pair[], range: TextRange) => TextRange | undefined, steps: number, overrides: Partial<ScanSettings> = {}): string[] {
	const pairs = scanPairs(text, { ...settings, ...overrides });
	const result: string[] = [];
	let range: TextRange = { start: cursor, end: cursor };
	for (let step = 0; step < steps; step++) {
		const next = pick(pairs, range);
		if (!next) { break; }
		range = next;
		result.push(text.slice(range.start, range.end));
	}
	return result;
}

suite('在层级间移动', () => {
	const text = 'a = [foo(bar(x))]';
	const steps = ['x', '(x)', 'bar(x)', '(bar(x))', 'foo(bar(x))', '[foo(bar(x))]'];

	test('扩选逐级向外，到最外层后不变', () => {
		assert.deepStrictEqual(ladder(text, 14, nextLevel, 10), steps);
	});

	test('含括号扩选只落在含括号的级别', () => {
		assert.deepStrictEqual(ladder(text, 14, nextBracketLevel, 10), ['(x)', '(bar(x))', '[foo(bar(x))]']);
	});

	test('缩选逐级向内，到最内层后不变', () => {
		const pairs = scanPairs(text, settings);
		let range = { start: 4, end: text.length };
		const result: string[] = [];
		for (let step = 0; step < 10; step++) {
			const inner = previousLevel(pairs, range);
			if (!inner) { break; }
			range = inner;
			result.push(text.slice(range.start, range.end));
		}
		assert.deepStrictEqual(result, steps.slice(0, -1).reverse());
	});

	test('没有配对时扩选和缩选都没有结果', () => {
		assert.strictEqual(nextLevel([], { start: 3, end: 3 }) ?? null, null);
		assert.strictEqual(previousLevel([], { start: 3, end: 3 }) ?? null, null);
	});

	test('选区跨出配对范围时不扩选', () => {
		const pairs = scanPairs('foo(bar) baz(qux)', settings);
		assert.strictEqual(nextLevel(pairs, { start: 3, end: 10 }) ?? null, null);
	});

	test('字符串里的括号不是一级', () => {
		assert.deepStrictEqual(ladder('foo("a(b", c)', 8, nextLevel, 5), ['a(b', '"a(b"', '"a(b", c', '("a(b", c)']);
		assert.deepStrictEqual(ladder('foo(a, "b)c")', 5, nextLevel, 5), ['a, "b)c"', '(a, "b)c")']);
		assert.deepStrictEqual(ladder("foo(\"it's (x\")", 11, nextLevel, 5), ['it\'s (x', '"it\'s (x"', '("it\'s (x")']);
		assert.deepStrictEqual(ladder('s = "a \\" b"', 9, nextLevel, 5), ['a \\" b', '"a \\" b"']);
	});

	test('注释算两级', () => {
		assert.deepStrictEqual(ladder('x = 1 //a(b', 9, nextLevel, 4, { lineComments: ['//'] }), ['a(b', '//a(b']);
		assert.deepStrictEqual(ladder('x = 1 /*a(b*/', 9, nextLevel, 4, { blockComments: [['/*', '*/']] }), ['a(b', '/*a(b*/']);
	});

	test('字符串里的配对挂在字符串内容下面', () => {
		const text = 'q = "WHERE (a = 1)"';
		assert.deepStrictEqual(ladder(text, 13, nextLevel, 6), ['a = 1', '(a = 1)', 'WHERE (a = 1)', '"WHERE (a = 1)"']);
		assert.deepStrictEqual(ladder(text, 13, nextBracketLevel, 6), ['(a = 1)', '"WHERE (a = 1)"']);

		const pairs = scanPairs(text, settings);
		const steps: string[] = [];
		let range: TextRange | undefined = { start: 4, end: 19 };
		while (range) {
			steps.push(text.slice(range.start, range.end));
			range = previousLevel(pairs, range);
		}
		assert.deepStrictEqual(steps, ['"WHERE (a = 1)"', 'WHERE (a = 1)', '(a = 1)', 'a = 1']);
	});

	test('括号在文档开头时正常扩选', () => {
		assert.deepStrictEqual(ladder('[a]', 2, nextLevel, 5), ['a', '[a]']);
		assert.deepStrictEqual(ladder('(abc)', 1, nextLevel, 5), ['abc', '(abc)']);
	});

	test('空括号只有一级', () => {
		assert.deepStrictEqual(ladder('x = (foo())', 9, nextLevel, 5), ['()', 'foo()', '(foo())']);
		assert.deepStrictEqual(ladder('("")', 2, nextLevel, 5), ['""', '("")']);
	});

	test('选区落在两级之间时取最内一级', () => {
		const pairs = scanPairs(text, settings);
		assert.deepStrictEqual(previousLevel(pairs, { start: 9, end: 12 }), { start: 12, end: 15 });
		assert.strictEqual(previousLevel(pairs, { start: 13, end: 13 }) ?? null, null);
	});
});
