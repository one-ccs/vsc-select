import { Pair } from './scanner';

export interface TextRange {
    start: number;
    end: number;
}

function sameRange(a: TextRange, b: TextRange): boolean {
    return a.start === b.start && a.end === b.end;
}

// 盖住整个选区，且比选区大
function containsStrictly(range: TextRange, selection: TextRange): boolean {
    return range.start <= selection.start && selection.end <= range.end && !sameRange(range, selection);
}

function size(range: TextRange): number {
    return range.end - range.start;
}

// 配对转成层级，顺序跟传入的配对一致；空内容和重复的范围只算一级
function toLevels(pairs: Pair[]): TextRange[] {
    const levels: TextRange[] = [];
    const add = (start: number, end: number) => {
        const last = levels[levels.length - 1];
        if (end > start && (!last || !sameRange({ start, end }, last))) {
            levels.push({ start, end });
        }
    };
    for (const pair of pairs) {
        add(pair.contentStart, pair.contentEnd);
        add(pair.start, pair.end);
    }
    return levels;
}

// 包含选区的配对，由内到外
function enclosingPairs(pairs: Pair[], selection: TextRange): Pair[] {
    return pairs
        .filter(pair => pair.start <= selection.start && selection.end <= pair.end)
        .sort((a, b) => size(a) - size(b));
}

// 范围内部的配对，连同范围自身的配对，由内到外
function innerPairs(pairs: Pair[], range: TextRange): Pair[] {
    return pairs
        .filter(pair => pair.start >= range.start && pair.end <= range.end)
        .sort((a, b) => size(a) - size(b));
}

// 严格包含选区的最内一级
export function nextLevel(pairs: Pair[], selection: TextRange): TextRange | undefined {
    return toLevels(enclosingPairs(pairs, selection)).find(level => containsStrictly(level, selection));
}

// 严格包含选区的最内一级含符号范围
export function nextBracketLevel(pairs: Pair[], selection: TextRange): TextRange | undefined {
    const pair = enclosingPairs(pairs, selection).find(pair => containsStrictly(pair, selection));
    return pair && { start: pair.start, end: pair.end };
}

// 选区所在一级的内一级
export function previousLevel(pairs: Pair[], selection: TextRange): TextRange | undefined {
    const current = toLevels(enclosingPairs(pairs, selection)).find(level => level.start <= selection.start && selection.end <= level.end);
    if (!current) { return undefined; }
    let inner: TextRange | undefined;
    for (const level of toLevels(innerPairs(pairs, current))) {
        if (containsStrictly(current, level)) { inner = level; }
    }
    return inner;
}
