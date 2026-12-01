import { beforeEach, describe, expect, it } from 'vitest';
import { EXAMPLES, decodeState, encodeState, insertText, loadSnippets, makeSnippet, normalizeFlags, saveSnippets } from './store';
import { parse } from './parser';
import { findMatches } from './matcher';

describe('state sharing', () => {
  it('round-trips unicode-safe state through the URL hash', () => {
    const s = { pattern: '(?<w>\\p{L}+)', flags: 'gu', text: 'héllo wörld 😀\nline 2', replacement: '[$<w>]' };
    const hash = encodeState(s);
    expect(hash).toMatch(/^#[A-Za-z0-9_-]+$/);
    expect(decodeState(hash)).toEqual(s);
  });

  it('rejects garbage', () => {
    expect(decodeState('#!!!')).toBeNull();
    expect(decodeState('#' + btoa('{"a":1}'))).toBeNull();
    expect(decodeState('')).toBeNull();
  });

  it('normalises flags', () => {
    expect(normalizeFlags('ygixg')).toBe('giy');
  });
});

describe('snippets', () => {
  beforeEach(() => localStorage.clear());

  it('persists and validates', () => {
    const sn = makeSnippet('  Numbers ', { pattern: '\\d+', flags: 'g', text: '1 2', replacement: '' });
    expect(sn.name).toBe('Numbers');
    saveSnippets([sn]);
    expect(loadSnippets()).toEqual([sn]);
    localStorage.setItem('regex-lab:snippets', '[{"id":1}]');
    expect(loadSnippets()).toEqual([]);
  });

  it('names unnamed snippets after their pattern', () => {
    expect(makeSnippet('', { pattern: 'abc', flags: '', text: '', replacement: '' }).name).toBe('abc');
  });
});

describe('built-in examples', () => {
  it.each(EXAMPLES.map((e) => [e.name, e] as const))('%s parses and matches its sample text', (_, ex) => {
    expect(() => parse(ex.pattern)).not.toThrow();
    expect(findMatches(ex.pattern, ex.flags, ex.text).matches.length).toBeGreaterThan(0);
  });

  it('ISO date example finds exactly the two valid dates', () => {
    const ex = EXAMPLES[0];
    expect(findMatches(ex.pattern, ex.flags, ex.text).matches.map((m) => m.value)).toEqual(['2024-03-15', '2024-04-02']);
  });
});

it('strips placeholders from cheat-sheet tokens', () => {
  expect(insertText('(?<name>…)')).toBe('(?<name>)');
});
