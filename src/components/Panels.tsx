import { For, Show, createSignal } from 'solid-js';
import type { Explanation } from '../lib/explain';
import type { Match } from '../lib/matcher';
import { CHEATSHEET, EXAMPLES, insertText, type Snippet } from '../lib/store';

export const groupClass = (i: number) => `g${((i - 1) % 6) + 1}`;

export function ExplainTree(props: { items: Explanation[]; onPick?: (span: [number, number]) => void }) {
  return (
    <ul class="tree">
      <For each={props.items}>
        {(e) => (
          <li class={e.group ? groupClass(e.group) : ''} classList={{ grp: !!e.group }}>
            <button class="line" type="button" title="Select this part of the pattern" onClick={() => e.span && props.onPick?.(e.span)}>
              <code class="src">{e.source || '∅'}</code>
              <span class="txt">{e.text}</span>
            </button>
            <Show when={e.children.length}>
              <ExplainTree items={e.children} onPick={props.onPick} />
            </Show>
          </li>
        )}
      </For>
    </ul>
  );
}

const show = (v: string | undefined) => (v === undefined ? <em class="undef">undefined</em> : v === '' ? <em class="undef">empty</em> : <code>{JSON.stringify(v).slice(1, -1)}</code>);

export function MatchesTable(props: { matches: Match[]; selected: number; onSelect: (i: number) => void }) {
  return (
    <Show when={props.matches.length} fallback={<p class="empty">No matches yet. Edit the pattern or the test text.</p>}>
      <ol class="matches">
        <For each={props.matches}>
          {(m, i) => (
            <li classList={{ sel: i() === props.selected }}>
              <button class="mhead" onClick={() => props.onSelect(i())} aria-pressed={i() === props.selected}>
                <span class="mi">#{i() + 1}</span>
                {show(m.value)}
                <span class="pos">
                  {m.index}–{m.end}
                </span>
              </button>
              <Show when={m.groups.length}>
                <table>
                  <tbody>
                    <For each={m.groups}>
                      {(g) => (
                        <tr class={groupClass(g.index)}>
                          <th scope="row">
                            <span class="gdot" />
                            {g.name ? `${g.index} · ${g.name}` : g.index}
                          </th>
                          <td>{show(g.value)}</td>
                          <td class="pos">{g.start !== undefined ? `${g.start}–${g.end}` : ''}</td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
              </Show>
            </li>
          )}
        </For>
      </ol>
    </Show>
  );
}

export function CheatSheet(props: { onInsert: (t: string) => void }) {
  return (
    <div class="cheat">
      <For each={CHEATSHEET}>
        {(sec) => (
          <section>
            <h3>{sec.title}</h3>
            <ul>
              <For each={sec.items}>
                {(it) => (
                  <li>
                    <button onClick={() => props.onInsert(insertText(it.token))} title={`Insert ${it.token}`}>
                      <code>{it.token}</code>
                      <span>{it.desc}</span>
                    </button>
                  </li>
                )}
              </For>
            </ul>
          </section>
        )}
      </For>
    </div>
  );
}

export function Snippets(props: { saved: Snippet[]; onLoad: (s: Snippet) => void; onSave: (name: string) => void; onDelete: (id: string) => void }) {
  const [name, setName] = createSignal('');
  const row = (s: Snippet, del: boolean) => (
    <li>
      <button class="snip" onClick={() => props.onLoad(s)}>
        <span class="sname">{s.name}</span>
        <code>
          /{s.pattern}/{s.flags}
        </code>
      </button>
      <Show when={del}>
        <button class="del" aria-label={`Delete snippet ${s.name}`} onClick={() => props.onDelete(s.id)}>
          ✕
        </button>
      </Show>
    </li>
  );
  return (
    <div class="snippets">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          props.onSave(name());
          setName('');
        }}
      >
        <label class="sr-only" for="snip-name">
          Snippet name
        </label>
        <input id="snip-name" placeholder="Name this pattern…" value={name()} onInput={(e) => setName(e.currentTarget.value)} />
        <button type="submit" class="btn accent">
          Save
        </button>
      </form>
      <h3>Saved</h3>
      <Show when={props.saved.length} fallback={<p class="empty">Nothing saved yet. Snippets stay in this browser.</p>}>
        <ul>
          <For each={props.saved}>{(s) => row(s, true)}</For>
        </ul>
      </Show>
      <h3>Examples</h3>
      <ul>
        <For each={EXAMPLES}>{(s) => row(s, false)}</For>
      </ul>
    </div>
  );
}
