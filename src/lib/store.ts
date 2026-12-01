export interface LabState {
  pattern: string;
  flags: string;
  text: string;
  replacement: string;
}

export interface Snippet extends LabState {
  id: string;
  name: string;
  builtin?: boolean;
}

export const FLAGS = ['g', 'i', 'm', 's', 'u', 'y'] as const;

export const EXAMPLES: Snippet[] = [
  {
    id: 'ex-date',
    name: 'ISO date',
    builtin: true,
    pattern: '(?<year>\\d{4})-(?<month>0[1-9]|1[0-2])-(?<day>0[1-9]|[12]\\d|3[01])',
    flags: 'g',
    text: 'Released 2024-03-15, patched 2024-04-02.\nNot a date: 2024-13-40 or 24-1-1.',
    replacement: '$<day>/$<month>/$<year>',
  },
  {
    id: 'ex-email',
    name: 'Email address',
    builtin: true,
    pattern: '\\b[\\w.+-]+@(?<domain>[\\w-]+(?:\\.[\\w-]+)+)\\b',
    flags: 'gi',
    text: 'Contact ada@example.com or grace.hopper+news@navy.mil.example\nnot-an-email@ or @nope.com',
    replacement: '<$&>',
  },
  {
    id: 'ex-url',
    name: 'URL',
    builtin: true,
    pattern: 'https?:\\/\\/(?<host>[\\w.-]+)(?::(?<port>\\d+))?(?<path>\\/[^\\s?#]*)?',
    flags: 'g',
    text: 'Docs at https://developer.mozilla.org/en-US/docs and http://localhost:8080/api/v1?x=1',
    replacement: '[$<host>]',
  },
  {
    id: 'ex-hex',
    name: 'Hex color',
    builtin: true,
    pattern: '#(?:[0-9a-f]{3}){1,2}\\b',
    flags: 'gi',
    text: 'body { color: #1A2B3C; background: #fff; border-color: #abcd; }',
    replacement: 'var(--c)',
  },
  {
    id: 'ex-dup',
    name: 'Repeated word',
    builtin: true,
    pattern: '\\b(\\w+)\\s+\\1\\b',
    flags: 'gi',
    text: 'This is is a test of the the duplicate finder. Paris in the\nthe spring.',
    replacement: '$1',
  },
];

export const DEFAULT_STATE: LabState = {
  pattern: EXAMPLES[0].pattern,
  flags: EXAMPLES[0].flags,
  text: EXAMPLES[0].text,
  replacement: EXAMPLES[0].replacement,
};

/** Normalise flags: known letters only, no duplicates, canonical order. */
export function normalizeFlags(flags: string): string {
  return FLAGS.filter((f) => flags.includes(f)).join('');
}

function toBase64Url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): string {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** Encode the whole lab state into a URL hash (UTF-8 safe, base64url). */
export function encodeState(s: LabState): string {
  return '#' + toBase64Url(JSON.stringify([s.pattern, s.flags, s.text, s.replacement]));
}

export function decodeState(hash: string): LabState | null {
  try {
    const v: unknown = JSON.parse(fromBase64Url(hash.replace(/^#/, '')));
    if (!Array.isArray(v) || v.length !== 4 || !v.every((x) => typeof x === 'string')) return null;
    return { pattern: v[0], flags: normalizeFlags(v[1]), text: v[2], replacement: v[3] };
  } catch {
    return null;
  }
}

const KEY = 'regex-lab:snippets';

export function loadSnippets(): Snippet[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is Snippet => typeof x?.id === 'string' && typeof x?.pattern === 'string' && typeof x?.name === 'string') : [];
  } catch {
    return [];
  }
}

export function saveSnippets(list: Snippet[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable */
  }
}

export function makeSnippet(name: string, s: LabState): Snippet {
  return { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name.trim() || s.pattern.slice(0, 24), ...s };
}

export interface CheatItem {
  token: string;
  desc: string;
}

export const CHEATSHEET: { title: string; items: CheatItem[] }[] = [
  {
    title: 'Characters',
    items: [
      { token: '.', desc: 'Any character except newline' },
      { token: '\\d', desc: 'Digit 0–9' },
      { token: '\\w', desc: 'Word character [A-Za-z0-9_]' },
      { token: '\\s', desc: 'Whitespace' },
      { token: '\\D', desc: 'Not a digit' },
      { token: '\\W', desc: 'Not a word character' },
      { token: '\\S', desc: 'Not whitespace' },
      { token: '\\p{L}', desc: 'Unicode letter (needs u)' },
    ],
  },
  {
    title: 'Classes',
    items: [
      { token: '[abc]', desc: 'One of a, b or c' },
      { token: '[^abc]', desc: 'Anything but a, b, c' },
      { token: '[a-z]', desc: 'Range a to z' },
    ],
  },
  {
    title: 'Anchors',
    items: [
      { token: '^', desc: 'Start of string / line' },
      { token: '$', desc: 'End of string / line' },
      { token: '\\b', desc: 'Word boundary' },
      { token: '\\B', desc: 'Not a word boundary' },
    ],
  },
  {
    title: 'Quantifiers',
    items: [
      { token: '*', desc: '0 or more' },
      { token: '+', desc: '1 or more' },
      { token: '?', desc: '0 or 1' },
      { token: '{3}', desc: 'Exactly 3' },
      { token: '{2,}', desc: '2 or more' },
      { token: '{2,5}', desc: '2 to 5' },
      { token: '+?', desc: 'Lazy: as few as possible' },
    ],
  },
  {
    title: 'Groups',
    items: [
      { token: '(…)', desc: 'Capture group' },
      { token: '(?<name>…)', desc: 'Named group' },
      { token: '(?:…)', desc: 'Group without capturing' },
      { token: '\\1', desc: 'Back-reference to group 1' },
      { token: 'a|b', desc: 'a or b' },
    ],
  },
  {
    title: 'Lookaround',
    items: [
      { token: '(?=…)', desc: 'Followed by' },
      { token: '(?!…)', desc: 'Not followed by' },
      { token: '(?<=…)', desc: 'Preceded by' },
      { token: '(?<!…)', desc: 'Not preceded by' },
    ],
  },
  {
    title: 'Replacement',
    items: [
      { token: '$1', desc: 'Group 1' },
      { token: '$<name>', desc: 'Named group' },
      { token: '$&', desc: 'Whole match' },
      { token: '$$', desc: 'Literal $' },
    ],
  },
];

/** Text actually inserted for a cheat-sheet token ("…" placeholders are dropped). */
export function insertText(token: string): string {
  return token.replace(/…/g, '');
}
