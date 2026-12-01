export interface GroupMatch {
  index: number; // 1-based group number
  name?: string;
  value: string | undefined;
  start?: number;
  end?: number;
}

export interface Match {
  index: number;
  end: number;
  value: string;
  groups: GroupMatch[];
}

export interface MatchResult {
  matches: Match[];
  error: string | null;
  /** True when the run stopped early (match cap or time budget). */
  truncated: boolean;
  ms: number;
}

export const MAX_MATCHES = 1000;
export const TIME_BUDGET_MS = 250;

/** Strip the engine's "Invalid regular expression: /pattern/flags: " prefix. */
export function cleanError(message: string, pattern: string): string {
  let m = message.replace(/^Invalid regular expression: /, '');
  const prefix = `/${pattern}/`;
  if (m.startsWith(prefix)) m = m.slice(prefix.length).replace(/^[a-z]*: /, '');
  return m;
}

export function buildRegex(pattern: string, flags: string): RegExp {
  // always request indices so group positions are available
  const f = flags.includes('d') ? flags : flags + 'd';
  return new RegExp(pattern, f);
}

/**
 * Run the pattern over `text`, collecting matches with group positions.
 * Guards against infinite loops on empty matches and caps the work done
 * (match count and elapsed time) so a pathological pattern can't freeze the UI for long.
 */
export function findMatches(pattern: string, flags: string, text: string, now: () => number = () => performance.now()): MatchResult {
  const t0 = now();
  if (!pattern) return { matches: [], error: null, truncated: false, ms: 0 };
  let re: RegExp;
  try {
    re = buildRegex(pattern, flags);
  } catch (e) {
    return { matches: [], error: cleanError((e as Error).message, pattern), truncated: false, ms: 0 };
  }
  const names = groupNames(pattern);
  const matches: Match[] = [];
  let truncated = false;
  if (!re.global) {
    const m = re.exec(text);
    if (m) matches.push(toMatch(m, names));
  } else {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      matches.push(toMatch(m, names));
      if (m[0] === '') re.lastIndex += re.unicode && (text.codePointAt(re.lastIndex) ?? 0) > 0xffff ? 2 : 1;
      if (matches.length >= MAX_MATCHES || now() - t0 > TIME_BUDGET_MS) {
        truncated = true;
        break;
      }
    }
  }
  return { matches, error: null, truncated, ms: now() - t0 };
}

/** Map capture group number -> name by scanning the pattern's opening parentheses. */
export function groupNames(pattern: string): Map<number, string> {
  const out = new Map<number, string>();
  // Group numbers follow the order of "(" that open capturing groups.
  let n = 0;
  let inClass = false;
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '\\') {
      i++;
      continue;
    }
    if (inClass) {
      if (c === ']') inClass = false;
      continue;
    }
    if (c === '[') inClass = true;
    else if (c === '(') {
      if (pattern[i + 1] !== '?') n++;
      else {
        const m = /^\(\?<([A-Za-z_$][\w$]*)>/.exec(pattern.slice(i));
        if (m) out.set(++n, m[1]);
      }
    }
  }
  return out;
}

function toMatch(m: RegExpExecArray, names: Map<number, string>): Match {
  const groups: GroupMatch[] = [];
  for (let i = 1; i < m.length; i++) {
    const pos = m.indices?.[i];
    groups.push({ index: i, name: names.get(i), value: m[i], start: pos?.[0], end: pos?.[1] });
  }
  return { index: m.index, end: m.index + m[0].length, value: m[0], groups };
}

export interface Segment {
  text: string;
  /** Index into matches, or -1 for plain text. */
  match: number;
}

/** Split text into plain and matched segments for highlighting. */
export function segments(text: string, matches: Match[]): Segment[] {
  const out: Segment[] = [];
  let pos = 0;
  matches.forEach((m, i) => {
    if (m.index < pos) return; // overlapping (sticky/lookahead edge cases)
    if (m.index > pos) out.push({ text: text.slice(pos, m.index), match: -1 });
    out.push({ text: text.slice(m.index, m.end), match: i });
    pos = m.end;
  });
  if (pos < text.length) out.push({ text: text.slice(pos), match: -1 });
  return out;
}

/** Replacement preview using the native String.replace semantics ($1, $<name>, $&, $$ …). */
export function replacePreview(pattern: string, flags: string, text: string, replacement: string): { output: string; error: string | null } {
  if (!pattern) return { output: text, error: null };
  try {
    return { output: text.replace(new RegExp(pattern, flags), replacement), error: null };
  } catch (e) {
    return { output: text, error: (e as Error).message };
  }
}
