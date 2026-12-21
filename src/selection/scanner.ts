export interface ScanSettings {
    brackets: [string, string][];
    quotes: string[];
    escapeChar: string;
    lineComments: string[];
    blockComments: [string, string][];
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
    escape: boolean;
    bailOnNewline: boolean;
}

type Frame = { start: number; bracket: Bracket } | (Span & { start: number });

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
    return { token: quote, close: quote, pattern: toCharPattern([quote[0], ...escapes, ...lineBreaks]), escape: true, bailOnNewline: quote.length === 1 };
}

function toBlockCommentSpan([open, close]: [string, string]): Span {
    return { token: open, close, pattern: toCharPattern([close[0]]), escape: false, bailOnNewline: false };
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

function toScanner(settings: ScanSettings) {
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
        quotesByFirst: groupByFirst(quotes),
        blockCommentsByFirst: groupByFirst(blockComments),
        lineCommentsByFirst: groupByFirst(lineComments),
        openersByFirst: groupByFirst(brackets),
        closersByFirst: groupByFirst(closes),
        codePattern,
    };
}

export function scanPairs(text: string, settings: ScanSettings): Pair[] {
    const { quotesByFirst, blockCommentsByFirst, lineCommentsByFirst, openersByFirst, closersByFirst, codePattern } = toScanner(settings);
    const pairs: Pair[] = [];
    const stack: Frame[] = [];
    let i = 0;

    while (i < text.length) {
        const top = stack[stack.length - 1];

        if (top && !('bracket' in top)) {
            top.pattern.lastIndex = i;
            const match = top.pattern.exec(text);
            if (!match) { break; }
            const m = match.index;
            // 转义字符连同它后面的字符一起跳过
            if (top.escape && settings.escapeChar && text.startsWith(settings.escapeChar, m)) {
                i = m + settings.escapeChar.length + 1;
                continue;
            }
            if (text.startsWith(top.close, m)) {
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
        if (!match) { break; }
        const m = match.index;
        const char = text[m];
        const span = matchSymbol(quotesByFirst.get(char), text, m) ?? matchSymbol(blockCommentsByFirst.get(char), text, m);
        if (span) {
            stack.push({ ...span, start: m });
            i = m + span.token.length;
            continue;
        }
        const lineComment = matchSymbol(lineCommentsByFirst.get(char), text, m);
        if (lineComment) {
            LINE_BREAK.lastIndex = m;
            const eol = LINE_BREAK.exec(text)?.index ?? text.length;
            pairs.push({ start: m, end: eol, contentStart: m + lineComment.token.length, contentEnd: eol });
            i = eol;
            continue;
        }
        const bracket = matchSymbol(openersByFirst.get(char), text, m);
        if (bracket) {
            stack.push({ start: m, bracket });
            i = m + bracket.token.length;
            continue;
        }
        // 先看是不是栈顶括号期待的闭合符号，`[1, 2]]` 里 `]]` 的后一个也能配对
        const opener = stack[stack.length - 1];
        if (opener && 'bracket' in opener && text.startsWith(opener.bracket.close, m)) {
            pairs.push({ start: opener.start, end: m + opener.bracket.close.length, contentStart: opener.start + opener.bracket.token.length, contentEnd: m });
            stack.pop();
            i = m + opener.bracket.close.length;
            continue;
        }
        // 不匹配的闭合括号跳过
        const close = matchSymbol(closersByFirst.get(char), text, m);
        i = m + (close?.token.length ?? 1);
    }

    return pairs;
}
