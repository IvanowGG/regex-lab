/**
 * A small recursive-descent parser for JavaScript regular expressions.
 * It builds an AST that the explainer turns into plain English.
 *
 * Grammar (simplified):
 *   pattern     := alternation
 *   alternation := sequence ('|' sequence)*
 *   sequence    := term*
 *   term        := atom quantifier?
 *   atom        := '(' group ')' | '[' class ']' | '\' escape | '.' | '^' | '$' | char
 */

export type GroupKind = 'capture' | 'named' | 'noncapture' | 'lookahead' | 'negLookahead' | 'lookbehind' | 'negLookbehind';

export type ClassItem =
  | { type: 'char'; value: string }
  | { type: 'range'; from: string; to: string }
  | { type: 'escape'; code: string; value?: string };

export type Node =
  | { type: 'alt'; options: Node[]; start: number; end: number }
  | { type: 'seq'; items: Node[]; start: number; end: number }
  | { type: 'group'; kind: GroupKind; name?: string; index?: number; body: Node; start: number; end: number }
  | { type: 'quant'; min: number; max: number; lazy: boolean; body: Node; start: number; end: number }
  | { type: 'char'; value: string; start: number; end: number }
  | { type: 'escape'; code: string; value?: string; start: number; end: number }
  | { type: 'class'; negated: boolean; items: ClassItem[]; start: number; end: number }
  | { type: 'dot'; start: number; end: number }
  | { type: 'anchor'; kind: 'start' | 'end'; start: number; end: number }
  | { type: 'boundary'; negated: boolean; start: number; end: number }
  | { type: 'backref'; ref: number | string; start: number; end: number };

export class RegexSyntaxError extends Error {
  constructor(
    message: string,
    public pos: number,
  ) {
    super(message);
    this.name = 'RegexSyntaxError';
  }
}

export interface ParseResult {
  ast: Node;
  groupCount: number;
  groupNames: string[];
}

/** Single-letter escapes that stand for a class of characters or a control char. */
const CLASS_ESCAPES = new Set(['d', 'D', 'w', 'W', 's', 'S']);
const CONTROL_ESCAPES: Record<string, string> = { n: '\n', r: '\r', t: '\t', f: '\f', v: '\v', '0': '\0' };

export function parse(source: string): ParseResult {
  let pos = 0;
  let groupCount = 0;
  const groupNames: string[] = [];

  const peek = (o = 0) => source[pos + o];
  const eof = () => pos >= source.length;
  const fail = (msg: string, at = pos): never => {
    throw new RegexSyntaxError(msg, at);
  };

  function parseAlternation(): Node {
    const start = pos;
    const options = [parseSequence()];
    while (peek() === '|') {
      pos++;
      options.push(parseSequence());
    }
    return options.length === 1 ? options[0] : { type: 'alt', options, start, end: pos };
  }

  function parseSequence(): Node {
    const start = pos;
    const items: Node[] = [];
    while (!eof() && peek() !== '|' && peek() !== ')') items.push(parseTerm());
    return { type: 'seq', items, start, end: pos };
  }

  function parseTerm(): Node {
    const atom = parseAtom();
    const q = parseQuantifier();
    if (!q) return atom;
    if (atom.type === 'anchor' || atom.type === 'boundary') fail('Nothing to repeat', atom.start);
    return { type: 'quant', ...q, body: atom, start: atom.start, end: pos };
  }

  function parseQuantifier(): { min: number; max: number; lazy: boolean } | null {
    const c = peek();
    let min: number, max: number;
    if (c === '*') [min, max] = [0, Infinity];
    else if (c === '+') [min, max] = [1, Infinity];
    else if (c === '?') [min, max] = [0, 1];
    else if (c === '{') {
      const m = /^\{(\d+)(,(\d*))?\}/.exec(source.slice(pos));
      if (!m) return null; // a literal "{"
      min = +m[1];
      max = m[2] === undefined ? min : m[3] === '' ? Infinity : +m[3];
      if (max < min) fail('Numbers out of order in {} quantifier');
      pos += m[0].length - 1;
    } else return null;
    pos++;
    let lazy = false;
    if (peek() === '?') {
      lazy = true;
      pos++;
    }
    if ('*+?'.includes(peek() ?? '_') || (peek() === '{' && /^\{\d+(,\d*)?\}/.test(source.slice(pos)))) fail('Nothing to repeat');
    return { min, max, lazy };
  }

  function parseAtom(): Node {
    const start = pos;
    const c = source[pos++];
    switch (c) {
      case '(':
        return parseGroup(start);
      case '[':
        return parseClass(start);
      case '\\':
        return parseEscape(start);
      case '.':
        return { type: 'dot', start, end: pos };
      case '^':
        return { type: 'anchor', kind: 'start', start, end: pos };
      case '$':
        return { type: 'anchor', kind: 'end', start, end: pos };
      case '*':
      case '+':
      case '?':
        return fail('Nothing to repeat', start);
      case ')':
        return fail('Unmatched ")"', start);
      case '{':
        if (/^\d+(,\d*)?\}/.test(source.slice(pos))) fail('Nothing to repeat', start);
        return { type: 'char', value: c, start, end: pos };
      default:
        return { type: 'char', value: c, start, end: pos };
    }
  }

  function parseGroup(start: number): Node {
    let kind: GroupKind = 'capture';
    let name: string | undefined;
    if (peek() === '?') {
      const two = source.slice(pos, pos + 3);
      if (two.startsWith('?:')) [kind, pos] = ['noncapture', pos + 2];
      else if (two.startsWith('?=')) [kind, pos] = ['lookahead', pos + 2];
      else if (two.startsWith('?!')) [kind, pos] = ['negLookahead', pos + 2];
      else if (two === '?<=') [kind, pos] = ['lookbehind', pos + 3];
      else if (two === '?<!') [kind, pos] = ['negLookbehind', pos + 3];
      else if (two.startsWith('?<')) {
        const m = /^\?<([A-Za-z_$][\w$]*)>/.exec(source.slice(pos));
        if (!m) fail('Invalid capture group name');
        name = m![1];
        if (groupNames.includes(name)) fail(`Duplicate capture group name "${name}"`);
        groupNames.push(name);
        kind = 'named';
        pos += m![0].length;
      } else fail('Invalid group');
    }
    const index = kind === 'capture' || kind === 'named' ? ++groupCount : undefined;
    const body = parseAlternation();
    if (peek() !== ')') fail('Unterminated group', start);
    pos++;
    return { type: 'group', kind, name, index, body, start, end: pos };
  }

  function parseClassAtom(): ClassItem {
    const c = source[pos++];
    if (c !== '\\') return { type: 'char', value: c };
    const e = source[pos++];
    if (e === undefined) fail('\\ at end of pattern');
    if (CLASS_ESCAPES.has(e)) return { type: 'escape', code: e };
    if (e in CONTROL_ESCAPES) return { type: 'char', value: CONTROL_ESCAPES[e] };
    if (e === 'b') return { type: 'char', value: '\b' };
    const hex = readHexEscape(e);
    if (hex !== null) return { type: 'char', value: hex };
    if (e === 'p' || e === 'P') return { type: 'escape', code: e, value: readProperty() };
    return { type: 'char', value: e };
  }

  function parseClass(start: number): Node {
    let negated = false;
    if (peek() === '^') {
      negated = true;
      pos++;
    }
    const items: ClassItem[] = [];
    while (!eof() && peek() !== ']') {
      const a = parseClassAtom();
      if (peek() === '-' && peek(1) !== undefined && peek(1) !== ']') {
        pos++;
        const b = parseClassAtom();
        if (a.type === 'char' && b.type === 'char') {
          if (a.value.codePointAt(0)! > b.value.codePointAt(0)!) fail('Range out of order in character class', pos - 1);
          items.push({ type: 'range', from: a.value, to: b.value });
        } else {
          items.push(a, { type: 'char', value: '-' }, b);
        }
      } else items.push(a);
    }
    if (eof()) fail('Unterminated character class', start);
    pos++;
    return { type: 'class', negated, items, start, end: pos };
  }

  function readHexEscape(e: string): string | null {
    if (e === 'x') {
      const m = /^[0-9a-fA-F]{2}/.exec(source.slice(pos));
      if (!m) return 'x';
      pos += 2;
      return String.fromCharCode(parseInt(m[0], 16));
    }
    if (e === 'u') {
      const braced = /^\{([0-9a-fA-F]{1,6})\}/.exec(source.slice(pos));
      if (braced) {
        pos += braced[0].length;
        return String.fromCodePoint(parseInt(braced[1], 16));
      }
      const m = /^[0-9a-fA-F]{4}/.exec(source.slice(pos));
      if (!m) return 'u';
      pos += 4;
      return String.fromCharCode(parseInt(m[0], 16));
    }
    return null;
  }

  function readProperty(): string {
    const m = /^\{([\w=]+)\}/.exec(source.slice(pos));
    if (!m) fail('Invalid Unicode property escape');
    pos += m![0].length;
    return m![1];
  }

  function parseEscape(start: number): Node {
    const e = source[pos++];
    if (e === undefined) fail('\\ at end of pattern', start);
    const end = () => pos;
    if (CLASS_ESCAPES.has(e)) return { type: 'escape', code: e, start, end: end() };
    if (e === 'b' || e === 'B') return { type: 'boundary', negated: e === 'B', start, end: end() };
    if (e in CONTROL_ESCAPES && !(e === '0' && /\d/.test(peek() ?? ''))) return { type: 'char', value: CONTROL_ESCAPES[e], start, end: end() };
    if (/[1-9]/.test(e)) {
      let num = e;
      while (/\d/.test(peek() ?? '')) num += source[pos++];
      return { type: 'backref', ref: +num, start, end: end() };
    }
    if (e === 'k') {
      const m = /^<([A-Za-z_$][\w$]*)>/.exec(source.slice(pos));
      if (!m) return { type: 'char', value: 'k', start, end: end() };
      pos += m[0].length;
      return { type: 'backref', ref: m[1], start, end: end() };
    }
    if (e === 'p' || e === 'P') return { type: 'escape', code: e, value: readProperty(), start, end: end() };
    if (e === 'c') {
      const l = peek();
      if (l && /[A-Za-z]/.test(l)) {
        pos++;
        return { type: 'char', value: String.fromCharCode(l.charCodeAt(0) % 32), start, end: end() };
      }
    }
    const hex = readHexEscape(e);
    if (hex !== null) return { type: 'char', value: hex, start, end: end() };
    return { type: 'char', value: e, start, end: end() };
  }

  const ast = parseAlternation();
  if (!eof()) fail(peek() === ')' ? 'Unmatched ")"' : `Unexpected "${peek()}"`);

  // validate backreferences now that every group is known
  (function check(n: Node) {
    if (n.type === 'backref') {
      if (typeof n.ref === 'number' && n.ref > groupCount && groupCount > 0) fail(`Reference to group ${n.ref}, but there are only ${groupCount}`, n.start);
      if (typeof n.ref === 'string' && !groupNames.includes(n.ref)) fail(`Reference to unknown group "${n.ref}"`, n.start);
    }
    if (n.type === 'alt') n.options.forEach(check);
    if (n.type === 'seq') n.items.forEach(check);
    if (n.type === 'group' || n.type === 'quant') check(n.body);
  })(ast);

  return { ast, groupCount, groupNames };
}
