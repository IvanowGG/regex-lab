import { For, Match as M, Show, Switch, createEffect, createMemo, createSignal, onCleanup, onMount } from 'solid-js';
import { RegexSyntaxError, parse } from './lib/parser';
import { FLAG_TEXT, explain } from './lib/explain';
import { findMatches, replacePreview } from './lib/matcher';
import { DEFAULT_STATE, FLAGS, decodeState, encodeState, loadSnippets, makeSnippet, saveSnippets, type Snippet } from './lib/store';
import Highlighter from './components/Highlighter';
import { CheatSheet, ExplainTree, MatchesTable, Snippets } from './components/Panels';
import './App.css';

type Tab = 'explain' | 'matches' | 'cheat' | 'snippets';
const TABS: { id: Tab; label: string }[] = [
  { id: 'explain', label: 'Explain' },
  { id: 'matches', label: 'Matches' },
  { id: 'cheat', label: 'Cheat sheet' },
  { id: 'snippets', label: 'Snippets' },
];

export default function App() {
  const params = new URLSearchParams(location.search);
  const initial = decodeState(location.hash) ?? DEFAULT_STATE;
  const [pattern, setPattern] = createSignal(initial.pattern);
  const [flags, setFlags] = createSignal(initial.flags);
  const [text, setText] = createSignal(initial.text);
  const [replacement, setReplacement] = createSignal(initial.replacement);
  const [tab, setTab] = createSignal<Tab>((params.get('tab') as Tab) || 'explain');
  const [selected, setSelected] = createSignal(0);
  const [saved, setSaved] = createSignal<Snippet[]>(loadSnippets());
  const [copied, setCopied] = createSignal(false);
  const forced = params.get('theme');
  const [theme, setTheme] = createSignal<'dark' | 'light'>(
    forced === 'light' || forced === 'dark' ? forced : ((localStorage.getItem('regex-lab:theme') as 'dark' | 'light' | null) ?? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')),
  );
  let patternInput!: HTMLInputElement;

  const parsed = createMemo(() => {
    try {
      const r = parse(pattern());
      return { ...r, error: null as RegexSyntaxError | null };
    } catch (e) {
      return { ast: null, groupCount: 0, groupNames: [], error: e as RegexSyntaxError };
    }
  });
  const result = createMemo(() => findMatches(pattern(), flags(), text()));
  const explanation = createMemo(() => {
    const p = parsed();
    return p.ast ? explain(p.ast, pattern()) : [];
  });
  const replaced = createMemo(() => replacePreview(pattern(), flags(), text(), replacement()));
  const error = createMemo(() => result().error ?? parsed().error?.message ?? null);

  createEffect(() => {
    document.documentElement.dataset.theme = theme();
    if (!forced) localStorage.setItem('regex-lab:theme', theme());
  });
  createEffect(() => {
    const hash = encodeState({ pattern: pattern(), flags: flags(), text: text(), replacement: replacement() });
    history.replaceState(null, '', location.pathname + location.search + hash);
  });
  createEffect(() => saveSnippets(saved()));
  createEffect(() => {
    if (selected() >= result().matches.length) setSelected(0);
  });

  const toggleFlag = (f: string) => setFlags(FLAGS.filter((x) => (x === f ? !flags().includes(x) : flags().includes(x))).join(''));

  function insert(token: string) {
    const el = patternInput;
    const s = el.selectionStart ?? pattern().length;
    const e = el.selectionEnd ?? s;
    const next = pattern().slice(0, s) + token + pattern().slice(e);
    setPattern(next);
    queueMicrotask(() => {
      el.focus();
      el.setSelectionRange(s + token.length, s + token.length);
    });
  }

  function load(s: Snippet) {
    setPattern(s.pattern);
    setFlags(s.flags);
    setText(s.text);
    setReplacement(s.replacement);
    setTab('explain');
  }

  async function share() {
    try {
      await navigator.clipboard.writeText(location.href);
    } catch {
      /* clipboard blocked: the URL is still in the address bar */
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  }

  onMount(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        patternInput.focus();
        patternInput.select();
      }
    };
    window.addEventListener('keydown', key);
    onCleanup(() => window.removeEventListener('keydown', key));
  });

  // caret marker under the pattern for parse errors
  const errorPos = () => parsed().error?.pos ?? -1;

  return (
    <div class="app">
      <header>
        <div class="brand">
          <span class="logo" aria-hidden="true">
            /<b>.*</b>/
          </span>
          <span>
            regex<span class="dim">-lab</span>
          </span>
        </div>
        <div class="head-actions">
          <button class="btn" onClick={share}>
            {copied() ? 'Link copied' : 'Share'}
          </button>
          <button class="btn icon" aria-label={`Switch to ${theme() === 'dark' ? 'light' : 'dark'} theme`} onClick={() => setTheme(theme() === 'dark' ? 'light' : 'dark')}>
            {theme() === 'dark' ? '☀' : '☾'}
          </button>
        </div>
      </header>

      <main>
        <section class="work">
          <div class="card pattern-card" classList={{ bad: !!error() }}>
            <label class="label" for="pattern">
              Pattern <kbd>Ctrl K</kbd>
            </label>
            <div class="pattern-row">
              <span class="slash">/</span>
              <input
                id="pattern"
                ref={patternInput}
                class="pattern"
                value={pattern()}
                onInput={(e) => setPattern(e.currentTarget.value)}
                spellcheck={false}
                autocomplete="off"
                aria-invalid={!!error()}
                aria-describedby="pattern-status"
              />
              <span class="slash">/</span>
              <span class="flags-text">{flags()}</span>
            </div>
            <Show when={errorPos() >= 0}>
              <div class="caret" aria-hidden="true">
                {' '.repeat(errorPos())}^
              </div>
            </Show>
            <div class="flags" role="group" aria-label="Flags">
              <For each={FLAGS}>
                {(f) => (
                  <button class="flag" aria-pressed={flags().includes(f)} title={FLAG_TEXT[f]} onClick={() => toggleFlag(f)}>
                    <b>{f}</b> <span>{FLAG_TEXT[f].split(':')[0]}</span>
                  </button>
                )}
              </For>
            </div>
            <p id="pattern-status" class="status" role="status">
              <Show
                when={!error()}
                fallback={
                  <span class="err">
                    <b>Error:</b> {error()}
                  </span>
                }
              >
                <span class="ok">
                  <b>{result().matches.length}</b> match{result().matches.length === 1 ? '' : 'es'}
                  {result().truncated ? ' (stopped early)' : ''} · {parsed().groupCount} group{parsed().groupCount === 1 ? '' : 's'} · {result().ms.toFixed(1)} ms
                </span>
              </Show>
            </p>
          </div>

          <div class="card">
            <div class="label">Test text</div>
            <Highlighter text={text()} matches={result().matches} onInput={setText} selected={selected()} onSelect={(i) => setSelected(i)} />
          </div>

          <div class="card">
            <label class="label" for="replacement">
              Replace with <span class="hint">$1 · $&lt;name&gt; · $&amp;</span>
            </label>
            <input id="replacement" class="replace-in" value={replacement()} onInput={(e) => setReplacement(e.currentTarget.value)} spellcheck={false} />
            <pre class="replace-out" aria-label="Replace preview">{replaced().output}</pre>
          </div>
        </section>

        <aside class="card side">
          <div class="tabs" role="tablist">
            <For each={TABS}>
              {(t) => (
                <button role="tab" aria-selected={tab() === t.id} onClick={() => setTab(t.id)}>
                  {t.label}
                  <Show when={t.id === 'matches'}>
                    <span class="count">{result().matches.length}</span>
                  </Show>
                </button>
              )}
            </For>
          </div>
          <div class="tab-body" role="tabpanel">
            <Switch>
              <M when={tab() === 'explain'}>
                <Show when={!parsed().error} fallback={<p class="empty">Fix the error to see an explanation.</p>}>
                  <Show when={pattern()} fallback={<p class="empty">Type a pattern to see it explained.</p>}>
                    <ExplainTree
                      items={explanation()}
                      onPick={([a, b]) => {
                        patternInput.focus();
                        patternInput.setSelectionRange(a, b);
                      }}
                    />
                  </Show>
                  <Show when={flags()}>
                    <div class="flag-notes">
                      <For each={flags().split('')}>
                        {(f) => (
                          <p>
                            <code>{f}</code> {FLAG_TEXT[f]}
                          </p>
                        )}
                      </For>
                    </div>
                  </Show>
                </Show>
              </M>
              <M when={tab() === 'matches'}>
                <MatchesTable matches={result().matches} selected={selected()} onSelect={setSelected} />
              </M>
              <M when={tab() === 'cheat'}>
                <CheatSheet onInsert={insert} />
              </M>
              <M when={tab() === 'snippets'}>
                <Snippets
                  saved={saved()}
                  onLoad={load}
                  onSave={(name) => setSaved([makeSnippet(name, { pattern: pattern(), flags: flags(), text: text(), replacement: replacement() }), ...saved()])}
                  onDelete={(id) => setSaved(saved().filter((s) => s.id !== id))}
                />
              </M>
            </Switch>
          </div>
        </aside>
      </main>
      <footer>Explanations come from regex-lab's own parser. Matching uses your browser's RegExp engine.</footer>
    </div>
  );
}
