import { describe, expect, it } from 'vitest';
import { RegexSyntaxError, parse, type Node } from './parser';
import { describeQuantifier, explain, type Explanation } from './explain';

const seqItems = (n: Node) => (n.type === 'seq' ? n.items : [n]);
const lines = (e: Explanation[], depth = 0): string[] => e.flatMap((x) => [`${'  '.repeat(depth)}${x.text}`, ...lines(x.children, depth + 1)]);
const explainSrc = (src: string) => lines(explain(parse(src).ast, src));

describe('parser', () => {
  it('parses literals into a sequence of chars with positions', () => {
    const { ast } = parse('ab');
    expect(ast).toMatchObject({ type: 'seq', items: [{ type: 'char', value: 'a', start: 0, end: 1 }, { type: 'char', value: 'b' }] });
  });

  it('parses alternation at the top level and inside groups', () => {
    const { ast } = parse('cat|dog|(a|b)');
    expect(ast.type).toBe('alt');
    if (ast.type !== 'alt') return;
    expect(ast.options).toHaveLength(3);
    const g = seqItems(ast.options[2])[0];
    expect(g).toMatchObject({ type: 'group', kind: 'capture', index: 1, body: { type: 'alt' } });
  });

  it('numbers capture groups in order and records names', () => {
    const r = parse('(?<year>\\d{4})-(\\d{2})(?:x)(?=y)');
    expect(r.groupCount).toBe(2);
    expect(r.groupNames).toEqual(['year']);
    const kinds = seqItems(r.ast).filter((n) => n.type === 'group').map((n) => (n.type === 'group' ? n.kind : ''));
    expect(kinds).toEqual(['named', 'capture', 'noncapture', 'lookahead']);
  });

  it('parses all lookaround kinds', () => {
    const kinds = seqItems(parse('(?=a)(?!b)(?<=c)(?<!d)').ast).map((n) => (n.type === 'group' ? n.kind : n.type));
    expect(kinds).toEqual(['lookahead', 'negLookahead', 'lookbehind', 'negLookbehind']);
  });

  it('parses quantifiers including braces and laziness', () => {
    const items = seqItems(parse('a*b+?c?d{3}e{2,}f{1,5}?').ast);
    expect(items.map((n) => (n.type === 'quant' ? [n.min, n.max, n.lazy] : null))).toEqual([
      [0, Infinity, false],
      [1, Infinity, true],
      [0, 1, false],
      [3, 3, false],
      [2, Infinity, false],
      [1, 5, true],
    ]);
  });

  it('treats a brace that is not a quantifier as a literal', () => {
    const items = seqItems(parse('a{x}').ast);
    expect(items.map((n) => n.type)).toEqual(['char', 'char', 'char', 'char']);
  });

  it('parses character classes with ranges, negation and escapes', () => {
    const [cls] = seqItems(parse('[^a-z0-9_\\d-]').ast);
    expect(cls).toMatchObject({
      type: 'class',
      negated: true,
      items: [
        { type: 'range', from: 'a', to: 'z' },
        { type: 'range', from: '0', to: '9' },
        { type: 'char', value: '_' },
        { type: 'escape', code: 'd' },
        { type: 'char', value: '-' },
      ],
    });
  });

  it('parses escapes, anchors, boundaries and backreferences', () => {
    const types = seqItems(parse('^\\w\\s\\b\\B\\.\\n\\x41\\u0042\\u{1F600}(a)\\1(?<n>b)\\k<n>\\p{L}$').ast).map((n) => {
      if (n.type === 'char') return `char:${n.value}`;
      if (n.type === 'escape') return `esc:${n.code}${n.value ?? ''}`;
      if (n.type === 'backref') return `ref:${n.ref}`;
      if (n.type === 'boundary') return n.negated ? 'nb' : 'b';
      if (n.type === 'anchor') return n.kind;
      return n.type;
    });
    expect(types).toEqual(['start', 'esc:w', 'esc:s', 'b', 'nb', 'char:.', 'char:\n', 'char:A', 'char:B', 'char:😀', 'group', 'ref:1', 'group', 'ref:n', 'esc:pL', 'end']);
  });

  it.each([
    ['(abc', 'Unterminated group'],
    ['abc)', 'Unmatched ")"'],
    ['[abc', 'Unterminated character class'],
    ['*a', 'Nothing to repeat'],
    ['a**', 'Nothing to repeat'],
    ['^*', 'Nothing to repeat'],
    ['a{3,1}', 'Numbers out of order'],
    ['[z-a]', 'Range out of order'],
    ['(?<n>a)(?<n>b)', 'Duplicate capture group name'],
    ['(a)\\2', 'only 1'],
    ['\\k<nope>(?<x>a)', 'unknown group'],
    ['(?x)', 'Invalid group'],
    ['abc\\', 'at end of pattern'],
  ])('rejects %s', (src, msg) => {
    expect(() => parse(src)).toThrow(RegexSyntaxError);
    expect(() => parse(src)).toThrow(msg);
  });

  it('agrees with the JS engine about validity on a corpus of patterns', () => {
    const valid = ['', 'a|', '(|)', '[]', '[^]', '\\d+\\.\\d*', '^(?:[a-z0-9!#$%&*+/=?^_`{|}~-]+)@example\\.com$', '(?<a>x)\\k<a>', 'a{,3}', '[\\]]', '\\/'];
    for (const p of valid) {
      expect(() => new RegExp(p)).not.toThrow();
      expect(() => parse(p)).not.toThrow();
    }
  });
});

describe('explainer', () => {
  it('merges literal runs into a single line', () => {
    expect(explainSrc('hello')).toEqual(['Match the text "hello"']);
    expect(explainSrc('a')).toEqual(['Match "a"']);
  });

  it('explains an ISO date pattern', () => {
    expect(explainSrc('^(?<year>\\d{4})-(\\d{2})$')).toEqual([
      'Assert the start of the string (or line, with the m flag)',
      'Capture group #1 "year"',
      '  Match a digit (0–9), exactly 4 times',
      'Match "-"',
      'Capture group #2',
      '  Match a digit (0–9), exactly 2 times',
      'Assert the end of the string (or line, with the m flag)',
    ]);
  });

  it('explains alternatives, classes and lazy quantifiers', () => {
    expect(explainSrc('cat|[^0-9 ]+?')).toEqual([
      'Match one of 2 alternatives',
      '  Alternative 1',
      '    Match the text "cat"',
      '  Alternative 2',
      '    Match any character except "0" to "9" or a space, one or more times, as few as possible (lazy)',
    ]);
  });

  it('explains repeated groups, lookarounds and backreferences', () => {
    expect(explainSrc('(?:ab)*(?!x)\\1')).toEqual([
      'Repeat zero or more times, as many as possible (greedy)',
      '  Group (without capturing)',
      '    Match the text "ab"',
      'Not followed by (negative lookahead)',
      '  Match "x"',
      'Match the same text as capture group #1',
    ]);
  });

  it('keeps the source slice and group index on each line', () => {
    const src = 'x(\\d+)';
    const e = explain(parse(src).ast, src);
    expect(e[1]).toMatchObject({ source: '(\\d+)', group: 1, span: [1, 6] });
    expect(e[1].children[0]).toMatchObject({ source: '\\d+', span: [2, 5] });
    expect(e[0].span).toEqual([0, 1]);
  });

  it('describes quantifier ranges', () => {
    expect(describeQuantifier(2, 5, false)).toBe('between 2 and 5 times, as many as possible (greedy)');
    expect(describeQuantifier(1, 1, false)).toBe('exactly 1 time');
    expect(describeQuantifier(3, Infinity, true)).toBe('3 or more times, as few as possible (lazy)');
  });

  it('describes control characters readably', () => {
    expect(explainSrc('\\t\\n')).toEqual(['Match a tab, then a newline']);
  });
});
