import { describe, expect, it } from 'vitest';
import { MAX_MATCHES, findMatches, groupNames, replacePreview, segments } from './matcher';

describe('findMatches', () => {
  it('finds all matches with the g flag and only the first without', () => {
    expect(findMatches('\\d+', 'g', 'a1 b22 c333').matches.map((m) => m.value)).toEqual(['1', '22', '333']);
    expect(findMatches('\\d+', '', 'a1 b22').matches.map((m) => m.value)).toEqual(['1']);
  });

  it('reports group values, names and positions', () => {
    const r = findMatches('(?<y>\\d{4})-(\\d{2})', 'g', 'on 2024-05!');
    expect(r.matches).toHaveLength(1);
    const [m] = r.matches;
    expect(m).toMatchObject({ index: 3, end: 10, value: '2024-05' });
    expect(m.groups).toEqual([
      { index: 1, name: 'y', value: '2024', start: 3, end: 7 },
      { index: 2, name: undefined, value: '05', start: 8, end: 10 },
    ]);
  });

  it('marks unmatched optional groups as undefined', () => {
    const [m] = findMatches('a(b)?', '', 'a').matches;
    expect(m.groups[0].value).toBeUndefined();
  });

  it('does not loop forever on empty matches', () => {
    const r = findMatches('x*', 'g', 'abc');
    expect(r.matches.length).toBe(4);
    expect(r.truncated).toBe(false);
  });

  it('steps over astral characters with the u flag', () => {
    expect(findMatches('(?:)', 'gu', '😀a').matches.map((m) => m.index)).toEqual([0, 2, 3]);
  });

  it('caps the number of matches', () => {
    const r = findMatches('.', 'g', 'x'.repeat(MAX_MATCHES + 50));
    expect(r.matches).toHaveLength(MAX_MATCHES);
    expect(r.truncated).toBe(true);
  });

  it('stops when the time budget is exceeded', () => {
    let t = 0;
    const r = findMatches('.', 'g', 'abcdef', () => (t += 100));
    expect(r.truncated).toBe(true);
    expect(r.matches.length).toBeLessThan(6);
  });

  it('returns engine errors instead of throwing', () => {
    const r = findMatches('(', 'g', 'x');
    expect(r.error).toMatch(/Unterminated group/);
    expect(findMatches('a', 'gg', 'a').error).toBeTruthy();
  });
});

describe('groupNames', () => {
  it('numbers groups by opening parenthesis, skipping classes, escapes and non-capturing groups', () => {
    expect([...groupNames('(a)(?:b)[(](?<x>c)\\((?<=d)(?<y>e)')]).toEqual([
      [2, 'x'],
      [3, 'y'],
    ]);
  });
});

describe('segments', () => {
  it('splits text into plain and matched parts', () => {
    const text = 'a1b22';
    const s = segments(text, findMatches('\\d+', 'g', text).matches);
    expect(s).toEqual([
      { text: 'a', match: -1 },
      { text: '1', match: 0 },
      { text: 'b', match: -1 },
      { text: '22', match: 1 },
    ]);
  });
});

describe('replacePreview', () => {
  it('supports $1, $<name>, $& and $$', () => {
    expect(replacePreview('(\\w+)@(?<d>\\w+)', 'g', 'me@home', '$<d>:$1 [$&] $$').output).toBe('home:me [me@home] $');
  });
  it('reports errors and leaves text unchanged', () => {
    expect(replacePreview('(', 'g', 'abc', 'x')).toMatchObject({ output: 'abc' });
    expect(replacePreview('(', 'g', 'abc', 'x').error).toBeTruthy();
  });
});
