export interface ScanSettings {
    brackets: [string, string][];
    quotes: string[];
    escapeChar: string;
}

// 一对配对的括号或引号，start/end 含符号，contentStart/contentEnd 不含
export interface Pair {
    start: number;
    end: number;
    contentStart: number;
    contentEnd: number;
}

interface Symbol {
    token: string;
}

interface Quote extends Symbol {
    pattern: RegExp;
}

// token 为左括号
interface Bracket extends Symbol {
    close: string;
}

type Frame = { start: number; quote: Quote } | { start: number; bracket: Bracket };

const SPECIAL = /[.*+?^${}()|[\]\\-]/g;

function toCharPattern(chars: Iterable<string>): RegExp {
    const escaped = [...chars].map(char => char.replace(SPECIAL, '\\$&')).join('');
    return new RegExp(`[${escaped}]`, 'g');
}

// 字符串里只需要留意该引号的首字符、转义字符和换行
function toStringQuote(quote: string, escapeChar: string): Quote {
    const lineBreaks = quote.length === 1 ? ['\r', '\n'] : [];
    const escapes = escapeChar ? [escapeChar[0]] : [];
    return { token: quote, pattern: toCharPattern([quote[0], ...escapes, ...lineBreaks]) };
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
        .sort((a, b) => b.length - a.length)
        .map(quote => toStringQuote(quote, settings.escapeChar));
    const brackets: Bracket[] = settings.brackets
        .filter(([open, close]) => open && close)
        .sort((a, b) => b[0].length - a[0].length)
        .map(([open, close]) => ({ token: open, close }));
    const closes: Symbol[] = brackets
        .map(bracket => ({ token: bracket.close }))
        .sort((a, b) => b.token.length - a.token.length);
    const codePattern = toCharPattern([...quotes, ...brackets, ...closes].map(symbol => symbol.token[0]));
    return {
        quotesByFirst: groupByFirst(quotes),
        openersByFirst: groupByFirst(brackets),
        closersByFirst: groupByFirst(closes),
        codePattern,
    };
}

export function scanPairs(text: string, settings: ScanSettings): Pair[] {
    const { quotesByFirst, openersByFirst, closersByFirst, codePattern } = toScanner(settings);
    const pairs: Pair[] = [];
    const stack: Frame[] = [];
    let i = 0;

    while (i < text.length) {
        const top = stack[stack.length - 1];

        if (top && 'quote' in top) {
            top.quote.pattern.lastIndex = i;
            const match = top.quote.pattern.exec(text);
            if (!match) { break; }
            const m = match.index;
            // 转义字符连同它后面的字符一起跳过
            if (settings.escapeChar && text.startsWith(settings.escapeChar, m)) {
                i = m + settings.escapeChar.length + 1;
                continue;
            }
            if (text.startsWith(top.quote.token, m)) {
                const tokenLength = top.quote.token.length;
                pairs.push({ start: top.start, end: m + tokenLength, contentStart: top.start + tokenLength, contentEnd: m });
                stack.pop();
                i = m + tokenLength;
                continue;
            }
            if (top.quote.token.length === 1) {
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
        const quote = matchSymbol(quotesByFirst.get(char), text, m);
        if (quote) {
            stack.push({ start: m, quote });
            i = m + quote.token.length;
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
            const close = opener.bracket.close;
            pairs.push({ start: opener.start, end: m + close.length, contentStart: opener.start + opener.bracket.token.length, contentEnd: m });
            stack.pop();
            i = m + close.length;
            continue;
        }
        const close = matchSymbol(closersByFirst.get(char), text, m);
        // 不匹配的闭合括号跳过
        i = m + (close?.token.length ?? 1);
    }

    return pairs;
}
