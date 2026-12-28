export interface ScanSettings {
    brackets: [string, string][];
    quotes: string[];
    escapeChar: string;
    lineComments: string[];
    blockComments: [string, string][];
    commentsInStrings: boolean;
}

// 一对配对的括号、引号、注释，start/end 含符号，contentStart/contentEnd 不含
export interface Pair {
    start: number;
    end: number;
    contentStart: number;
    contentEnd: number;
}

interface Symbol {
    token: string;
}

interface Bracket extends Symbol {
    close: string;
}

// 从开始符号到结束符号的片段，字符串和块注释共用；token 为开始符号
interface Span extends Symbol {
    close: string;
    pattern: RegExp;
    // 字符串为 true，块注释为 false
    quote: boolean;
    bailOnNewline: boolean;
}

type Frame = { start: number; bracket: Bracket } | (Span & { start: number });

interface Scanner {
    escapeChar: string;
    quotesByFirst: Map<string, Span[]>;
    blockCommentsByFirst: Map<string, Span[]> | undefined;
    lineCommentsByFirst: Map<string, Symbol[]> | undefined;
    openersByFirst: Map<string, Bracket[]>;
    closersByFirst: Map<string, Symbol[]>;
    codePattern: RegExp;
}

const SPECIAL = /[.*+?^${}()|[\]\\-]/g;
const LINE_BREAK = /[\r\n]/g;

function toCharPattern(chars: Iterable<string>): RegExp {
    const escaped = [...chars].map(char => char.replace(SPECIAL, '\\$&')).join('');
    return new RegExp(`[${escaped}]`, 'g');
}

// 字符串里只需要留意该引号的首字符、转义字符和换行
function toQuoteSpan(quote: string, escapeChar: string): Span {
    const escapes = escapeChar ? [escapeChar[0]] : [];
    const lineBreaks = quote.length === 1 ? ['\r', '\n'] : [];
    return { token: quote, close: quote, pattern: toCharPattern([quote[0], ...escapes, ...lineBreaks]), quote: true, bailOnNewline: quote.length === 1 };
}

function toBlockCommentSpan([open, close]: [string, string]): Span {
    return { token: open, close, pattern: toCharPattern([close[0]]), quote: false, bailOnNewline: false };
}

function byTokenLength<T extends Symbol>(a: T, b: T): number {
    return b.token.length - a.token.length;
}

// 同首字符的符号分为一组，传入的符号需已按长的在前排好
function groupByFirst<T extends Symbol>(symbols: T[]): Map<string, T[]> {
    const groups = new Map<string, T[]>();
    for (const symbol of symbols) {
        const sameFirst = groups.get(symbol.token[0]);
        if (sameFirst) {
            sameFirst.push(symbol);
        } else {
            groups.set(symbol.token[0], [symbol]);
        }
    }
    return groups;
}

// 以 index 为起点匹配的符号
function matchSymbol<T extends Symbol>(symbols: T[] | undefined, text: string, index: number): T | undefined {
    return symbols?.find(symbol => text.startsWith(symbol.token, index));
}

function toScanner(settings: ScanSettings): Scanner {
    const quotes = settings.quotes
        .filter(quote => quote)
        .map(quote => toQuoteSpan(quote, settings.escapeChar))
        .sort(byTokenLength);
    const blockComments = settings.blockComments
        .filter(([open, close]) => open && close)
        .map(toBlockCommentSpan)
        .sort(byTokenLength);
    const lineComments = settings.lineComments
        .filter(comment => comment)
        .map(comment => ({ token: comment }))
        .sort(byTokenLength);
    const brackets: Bracket[] = settings.brackets
        .filter(([open, close]) => open && close)
        .map(([open, close]) => ({ token: open, close }))
        .sort(byTokenLength);
    const closes = brackets.map(bracket => ({ token: bracket.close })).sort(byTokenLength);
    const codePattern = toCharPattern([quotes, blockComments, lineComments, brackets, closes].flat().map(symbol => symbol.token[0]));
    return {
        escapeChar: settings.escapeChar,
        quotesByFirst: groupByFirst(quotes),
        blockCommentsByFirst: groupByFirst(blockComments),
        lineCommentsByFirst: groupByFirst(lineComments),
        openersByFirst: groupByFirst(brackets),
        closersByFirst: groupByFirst(closes),
        codePattern,
    };
}

// 扫描 [from, to)，from 按代码状态处理；字符串内容用 inner 再扫一遍
function scanRange(text: string, from: number, to: number, scanner: Scanner, inner: Scanner): Pair[] {
    const { escapeChar, quotesByFirst, blockCommentsByFirst, lineCommentsByFirst, openersByFirst, closersByFirst, codePattern } = scanner;
    const pairs: Pair[] = [];
    const stack: Frame[] = [];
    let i = from;

    while (i < to) {
        const top = stack[stack.length - 1];

        if (top && !('bracket' in top)) {
            top.pattern.lastIndex = i;
            const match = top.pattern.exec(text);
            // 没有结束符号：没闭合的引号或块注释
            if (!match || match.index >= to) { break; }
            const m = match.index;
            // 转义字符连同它后面的字符一起跳过
            if (top.quote && escapeChar && text.startsWith(escapeChar, m)) {
                i = m + escapeChar.length + 1;
                continue;
            }
            if (text.startsWith(top.close, m)) {
                // 字符串的内容按代码再扫一遍，配对排在字符串前面
                if (top.quote) {
                    pairs.push(...scanRange(text, top.start + top.token.length, m, inner, inner));
                }
                pairs.push({ start: top.start, end: m + top.close.length, contentStart: top.start + top.token.length, contentEnd: m });
                stack.pop();
                i = m + top.close.length;
                continue;
            }
            if (top.bailOnNewline) {
                // 单字符引号遇到换行仍未闭合，当作落单的引号
                stack.pop();
            }
            i = m + 1;
            continue;
        }

        codePattern.lastIndex = i;
        const match = codePattern.exec(text);
        if (!match || match.index >= to) { break; }
        const m = match.index;
        const char = text[m];
        const span = matchSymbol(quotesByFirst.get(char), text, m) ?? matchSymbol(blockCommentsByFirst?.get(char), text, m);
        if (span) {
            stack.push({ ...span, start: m });
            i = m + span.token.length;
            continue;
        }
        const lineComment = matchSymbol(lineCommentsByFirst?.get(char), text, m);
        if (lineComment) {
            LINE_BREAK.lastIndex = m;
            const eol = Math.min(LINE_BREAK.exec(text)?.index ?? to, to);
            pairs.push({ start: m, end: eol, contentStart: m + lineComment.token.length, contentEnd: eol });
            i = eol;
            continue;
        }
        // 先看是不是栈顶括号期待的闭合符号：`[1, 2]]` 里 `]]` 的后一个能配对，
        // `<a>` 在正反两个方向都配成括号时也不会把 > 当成新的开始
        const opener = stack[stack.length - 1];
        if (opener && 'bracket' in opener && text.startsWith(opener.bracket.close, m)) {
            pairs.push({ start: opener.start, end: m + opener.bracket.close.length, contentStart: opener.start + opener.bracket.token.length, contentEnd: m });
            stack.pop();
            i = m + opener.bracket.close.length;
            continue;
        }
        const bracket = matchSymbol(openersByFirst.get(char), text, m);
        if (bracket) {
            stack.push({ start: m, bracket });
            i = m + bracket.token.length;
            continue;
        }
        // 不匹配的闭合括号跳过
        const close = matchSymbol(closersByFirst.get(char), text, m);
        i = m + (close?.token.length ?? 1);
    }

    return pairs;
}

export function scanPairs(text: string, settings: ScanSettings): Pair[] {
    const scanner = toScanner(settings);
    // 字符串内容里默认不认注释符号
    const inner = settings.commentsInStrings
        ? scanner
        : { ...scanner, blockCommentsByFirst: undefined, lineCommentsByFirst: undefined };
    return scanRange(text, 0, text.length, scanner, inner);
}
