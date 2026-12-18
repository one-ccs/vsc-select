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

interface Quote {
    token: string;
    pattern: RegExp;
}

type Frame = { start: number; quote: Quote } | { start: number; close: string };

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

function toScanner(settings: ScanSettings) {
    const quotes = [...settings.quotes].sort((a, b) => b.length - a.length).map(quote => toStringQuote(quote, settings.escapeChar));
    const quotesByFirst = new Map<string, Quote[]>();
    for (const quote of quotes) {
        const sameFirst = quotesByFirst.get(quote.token[0]);
        if (sameFirst) {
            sameFirst.push(quote);
        } else {
            quotesByFirst.set(quote.token[0], [quote]);
        }
    }
    const closeByOpen = new Map(settings.brackets);
    const codePattern = toCharPattern([...quotes.map(quote => quote.token[0]), ...closeByOpen.keys(), ...closeByOpen.values()]);
    return { quotesByFirst, closeByOpen, closers: new Set(closeByOpen.values()), codePattern };
}

export function scanPairs(text: string, settings: ScanSettings): Pair[] {
    const { quotesByFirst, closeByOpen, closers, codePattern } = toScanner(settings);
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
        const quote = quotesByFirst.get(char)?.find(quote => text.startsWith(quote.token, m));
        if (quote) {
            stack.push({ start: m, quote });
            i = m + quote.token.length;
            continue;
        }
        const close = closeByOpen.get(char);
        if (close !== undefined) {
            stack.push({ start: m, close });
            i = m + 1;
            continue;
        }
        i = m + 1;
        // 不匹配的闭合括号跳过
        if (closers.has(char)) {
            const opener = stack[stack.length - 1];
            if (opener && 'close' in opener && opener.close === char) {
                pairs.push({ start: opener.start, end: m + 1, contentStart: opener.start + 1, contentEnd: m });
                stack.pop();
            }
        }
    }

    return pairs;
}
