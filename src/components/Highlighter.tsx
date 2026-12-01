import { For, createMemo } from 'solid-js';
import { segments, type Match } from '../lib/matcher';

interface Props {
  text: string;
  matches: Match[];
  onInput: (v: string) => void;
  selected: number;
  onSelect: (i: number) => void;
}

/**
 * A textarea with a highlight layer behind it. Both share the exact same
 * font metrics, padding and wrapping, so marks line up with the typed text.
 */
export default function Highlighter(props: Props) {
  let back!: HTMLDivElement;
  const segs = createMemo(() => segments(props.text, props.matches));

  const syncScroll = (e: Event) => {
    const t = e.currentTarget as HTMLTextAreaElement;
    back.scrollTop = t.scrollTop;
    back.scrollLeft = t.scrollLeft;
  };

  const pickAtCaret = (e: Event) => {
    const pos = (e.currentTarget as HTMLTextAreaElement).selectionStart;
    const i = props.matches.findIndex((m) => pos >= m.index && pos <= m.end);
    if (i >= 0) props.onSelect(i);
  };

  return (
    <div class="hl">
      <div class="hl-back" ref={back} aria-hidden="true">
        <For each={segs()}>
          {(s) =>
            s.match < 0 ? (
              s.text
            ) : (
              <mark classList={{ alt: s.match % 2 === 1, sel: s.match === props.selected }}>{s.text}</mark>
            )
          }
        </For>
        {/* keep a trailing newline visible */}
        {'\n'}
      </div>
      <textarea
        class="hl-input"
        value={props.text}
        spellcheck={false}
        aria-label="Test text"
        onInput={(e) => props.onInput(e.currentTarget.value)}
        onScroll={syncScroll}
        onClick={pickAtCaret}
        onKeyUp={pickAtCaret}
      />
    </div>
  );
}
