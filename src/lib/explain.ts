import type { ClassItem, Node } from './parser';

export interface Explanation {
  text: string;
  /** Pattern slice this line describes. */
  source: string;
  /** [start, end) offsets of `source` in the pattern. */
  span?: [number, number];
  /** Capture group index, used to color the line like the group's matches. */
  group?: number;
  children: Explanation[];
}

const ESCAPE_TEXT: Record<string, string> = {
  d: 'a digit (0–9)',
  D: 'any character except a digit',
  w: 'a word character (letter, digit or _)',
  W: 'any character except a word character',
  s: 'a whitespace character',
  S: 'any character except whitespace',
};

const NAMED_CHARS: Record<string, string> = {
  '\n': 'a newline',
  '\r': 'a carriage return',
  '\t': 'a tab',
  '\f': 'a form feed',
  '\v': 'a vertical tab',
  '\0': 'a NUL character',
  '\b': 'a backspace',
  ' ': 'a space',
};

export function describeChar(c: string): string {
  if (NAMED_CHARS[c]) return NAMED_CHARS[c];
  const cp = c.codePointAt(0)!;
  if (cp < 32 || cp === 127) return `the control character U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
  return `"${c}"`;
}

function describeClassItem(i: ClassItem): string {
  if (i.type === 'range') return `${describeChar(i.from)} to ${describeChar(i.to)}`;
  if (i.type === 'escape') return describeEscape(i.code, i.value);
  return describeChar(i.value);
}

function describeEscape(code: string, value?: string): string {
  if (code === 'p') return `a character with Unicode property ${value}`;
  if (code === 'P') return `a character without Unicode property ${value}`;
  return ESCAPE_TEXT[code] ?? `"${code}"`;
}

function list(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} or ${parts[parts.length - 1]}`;
}

export function describeQuantifier(min: number, max: number, lazy: boolean): string {
  let t: string;
  if (min === 0 && max === Infinity) t = 'zero or more times';
  else if (min === 1 && max === Infinity) t = 'one or more times';
  else if (min === 0 && max === 1) t = 'optionally (zero or one time)';
  else if (min === max) t = `exactly ${min} time${min === 1 ? '' : 's'}`;
  else if (max === Infinity) t = `${min} or more times`;
  else t = `between ${min} and ${max} times`;
  if (min !== max) t += lazy ? ', as few as possible (lazy)' : ', as many as possible (greedy)';
  return t;
}

const GROUP_TEXT = {
  noncapture: 'Group (without capturing)',
  lookahead: 'Followed by (lookahead, not consumed)',
  negLookahead: 'Not followed by (negative lookahead)',
  lookbehind: 'Preceded by (lookbehind, not consumed)',
  negLookbehind: 'Not preceded by (negative lookbehind)',
} as const;

/** Short one-line description of a single atom (used for quantified atoms and literals). */
function atomText(n: Node): string | null {
  switch (n.type) {
    case 'char':
      return describeChar(n.value);
    case 'escape':
      return describeEscape(n.code, n.value);
    case 'dot':
      return 'any character (except a newline unless the s flag is set)';
    case 'class': {
      const items = n.items.map(describeClassItem);
      if (!items.length) return n.negated ? 'any character' : 'nothing (an empty class never matches)';
      return `${n.negated ? 'any character except' : 'one of'} ${list(items)}`;
    }
    default:
      return null;
  }
}

export function explain(n: Node, src: string): Explanation[] {
  const at = (x: { start: number; end: number }) => ({ source: src.slice(x.start, x.end), span: [x.start, x.end] as [number, number] });
  switch (n.type) {
    case 'alt':
      return [
        {
          text: `Match one of ${n.options.length} alternatives`,
          ...at(n),
          children: n.options.map((o, i) => ({
            text: `Alternative ${i + 1}`,
            ...at(o),
            children: explain(o, src),
          })),
        },
      ];
    case 'seq': {
      const out: Explanation[] = [];
      let i = 0;
      while (i < n.items.length) {
        const item = n.items[i];
        if (item.type === 'char') {
          // merge consecutive literal characters into one line
          let j = i;
          const chars: string[] = [];
          for (let k = i; k < n.items.length; k++) {
            const it = n.items[k];
            if (it.type !== 'char') break;
            chars.push(it.value);
            j = k + 1;
          }
          const lit = chars.join('');
          // eslint-disable-next-line no-control-regex
          const printable = !/[\u0000-\u001f\u007f]/.test(lit);
          out.push({
            text: chars.length === 1 || !printable ? `Match ${chars.map(describeChar).join(', then ')}` : `Match the text "${lit}"`,
            ...at({ start: item.start, end: n.items[j - 1].end }),
            children: [],
          });
          i = j;
          continue;
        }
        out.push(...explain(item, src));
        i++;
      }
      if (!out.length) out.push({ text: 'Match the empty string', source: '', children: [] });
      return out;
    }
    case 'group': {
      const body = explain(n.body, src);
      if (n.kind === 'capture' || n.kind === 'named') {
        return [
          {
            text: n.kind === 'named' ? `Capture group #${n.index} "${n.name}"` : `Capture group #${n.index}`,
            ...at(n),
            group: n.index,
            children: body,
          },
        ];
      }
      return [{ text: GROUP_TEXT[n.kind], ...at(n), children: body }];
    }
    case 'quant': {
      const q = describeQuantifier(n.min, n.max, n.lazy);
      const simple = atomText(n.body);
      if (simple) return [{ text: `Match ${simple}, ${q}`, ...at(n), children: [] }];
      const inner = explain(n.body, src);
      return [{ text: `Repeat ${q}`, ...at(n), children: inner }];
    }
    case 'anchor':
      return [
        {
          text: n.kind === 'start' ? 'Assert the start of the string (or line, with the m flag)' : 'Assert the end of the string (or line, with the m flag)',
          ...at(n),
          children: [],
        },
      ];
    case 'boundary':
      return [{ text: n.negated ? 'Assert a position that is not a word boundary' : 'Assert a word boundary', ...at(n), children: [] }];
    case 'backref':
      return [
        {
          text: typeof n.ref === 'number' ? `Match the same text as capture group #${n.ref}` : `Match the same text as group "${n.ref}"`,
          ...at(n),
          children: [],
        },
      ];
    default:
      return [{ text: `Match ${atomText(n)}`, ...at(n), children: [] }];
  }
}

export const FLAG_TEXT: Record<string, string> = {
  g: 'global: find all matches, not just the first',
  i: 'ignore case',
  m: 'multiline: ^ and $ match at line breaks',
  s: 'dotAll: . also matches newlines',
  u: 'unicode: treat the pattern as Unicode code points',
  y: 'sticky: match only at lastIndex',
  d: 'indices: record start/end of each group',
};
