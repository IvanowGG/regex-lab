import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'solid-js/web';
import App from './App';

let dispose: (() => void) | undefined;
beforeEach(() => {
  localStorage.clear();
  history.replaceState(null, '', '/');
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q })) as unknown as typeof window.matchMedia;
  document.body.innerHTML = '<div id="root"></div>';
  dispose = render(() => <App />, document.getElementById('root')!);
});
afterEach(() => dispose?.());

const $ = <T extends Element>(s: string) => document.querySelector<T>(s)!;
const type = (el: HTMLInputElement | HTMLTextAreaElement, v: string) => {
  el.value = v;
  el.dispatchEvent(new Event('input', { bubbles: true }));
};

describe('<App>', () => {
  it('starts with the ISO date example, two highlighted matches and an explanation', () => {
    expect($('.status').textContent).toContain('2 matches');
    expect(document.querySelectorAll('.hl-back mark')).toHaveLength(2);
    expect($('.tree').textContent).toContain('Capture group #1 "year"');
    expect($('.replace-out').textContent).toContain('15/03/2024');
  });

  it('updates live and reports parse errors with a caret', () => {
    type($<HTMLInputElement>('#pattern'), String.raw`\d+(`);
    expect($('.status').textContent).toMatch(/Error/);
    expect($('.caret')).toBeTruthy();
    type($<HTMLInputElement>('#pattern'), String.raw`\d+`);
    expect($('.status').textContent).toContain('12 matches');
    expect(location.hash.length).toBeGreaterThan(10);
  });

  it('toggles flags', () => {
    type($<HTMLInputElement>('#pattern'), 'released');
    expect($('.status').textContent).toContain('0 matches');
    $<HTMLButtonElement>('button.flag[title^="ignore"]').click();
    expect($('.flags-text').textContent).toBe('gi');
    expect($('.status').textContent).toContain('1 match');
  });

  it('saves a snippet', () => {
    [...document.querySelectorAll<HTMLButtonElement>('[role=tab]')].find((b) => b.textContent?.startsWith('Snippets'))!.click();
    type($<HTMLInputElement>('#snip-name'), 'Dates');
    $('.snippets form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(JSON.parse(localStorage.getItem('regex-lab:snippets')!)[0].name).toBe('Dates');
  });
});
