<div align="center">

<img src="public/favicon.svg" width="76" alt="regex-lab logo" />

# regex-lab

**Test regular expressions with live highlighting and capture groups, and get a plain-English explanation of any pattern.**

[![CI](https://github.com/IvanowGG/regex-lab/actions/workflows/ci.yml/badge.svg)](https://github.com/IvanowGG/regex-lab/actions/workflows/ci.yml)
[![Pages](https://github.com/IvanowGG/regex-lab/actions/workflows/pages.yml/badge.svg)](https://ivanowgg.github.io/regex-lab/)
[![Release](https://img.shields.io/github/v/release/IvanowGG/regex-lab?sort=semver)](https://github.com/IvanowGG/regex-lab/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
![SolidJS](https://img.shields.io/badge/SolidJS-1.9-2c4f7c?logo=solid&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)

[**Open the lab →**](https://ivanowgg.github.io/regex-lab/)

<img src="docs/screenshots/home-dark.png" alt="regex-lab: pattern, highlighted matches, replace preview and explanation tree" width="900" />

</div>

## Features

- **Live match highlighting**: matches are marked in the test text as you type, alternating colors make neighbouring matches easy to tell apart, and clicking a match selects it.
- **Plain-English explanations from regex-lab's own parser**: a hand-written recursive-descent parser turns the pattern into an AST, and the explainer renders it as a nested tree. Each line shows the pattern slice it describes, capture groups are color-coded, and clicking a line selects that slice in the pattern box.
- **Matches and groups table**: every match with its position, numbered and named groups, their values and their indices. An optional group that did not take part shows as `undefined`.
- **Replace preview** with `$1`, `$<name>`, `$&` and `$$`, using the engine's real `String.replace` semantics.
- **Flags**: toggle `g i m s u y`. Each flag shows a short explanation.
- **Helpful errors**: syntax errors (unterminated groups, `Nothing to repeat`, out-of-order ranges, duplicate group names, bad backreferences) are reported with a caret under the exact position.
- **Runaway-pattern guard**: matching stops after 1,000 matches or 250 ms, and empty matches always move forward (they step over astral characters with the `u` flag).
- **Cheat sheet**: click a token to insert it at the cursor in the pattern.
- **Snippets**: save your own patterns in `localStorage`. Five built-in examples are included (ISO date, email, URL, hex color, repeated word).
- **Share**: the pattern, flags, test text and replacement are kept in the URL hash (UTF-8-safe base64url), so you can send the link as is.
- **Dark and light themes**, keyboard focus with <kbd>Ctrl</kbd>+<kbd>K</kbd>, and a responsive layout.

## Quick start

```bash
npm install
npm run dev          # http://localhost:5173
```

## Installation

| Way | How |
| --- | --- |
| **Use it online** | `https://ivanowgg.github.io/regex-lab/` |
| **Release zip** | Download `regex-lab-vX.Y.Z.zip` from [Releases](https://github.com/IvanowGG/regex-lab/releases), unzip it, and serve the folder (`npx serve .`). It is built with relative paths. |
| **From source** | `npm install && npm run build`. The static site is written to `dist/`. |
| **Your own GitHub Pages** | Fork the repo and set *Settings → Pages → Source* to **GitHub Actions**. |

## Usage

Type `\b(\w+)\s+\1\b` with the `gi` flags, and **Explain** shows:

```
\b        Assert a word boundary
(\w+)     Capture group #1
  \w+       Match a word character (letter, digit or _), one or more times, as many as possible (greedy)
\s+       Match a whitespace character, one or more times, as many as possible (greedy)
\1        Match the same text as capture group #1
\b        Assert a word boundary
```

Against `This is is a test of the the duplicate finder` there are 2 matches (`is is`, `the the`). The replacement `$1` turns the text into `This is a test of the duplicate finder`.

| Shortcut | Action |
| --- | --- |
| <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>K</kbd> | Focus and select the pattern |
| Click a match in the text | Select it in the Matches tab |

## Configuration

| URL part | Example | Effect |
| --- | --- | --- |
| Hash | `#WyJcXGQrIiwiZyIsIjEgMiIsIiJd` | Pattern, flags, text and replacement (base64url JSON) |
| `?theme=` | `?theme=light` | Force a theme without changing your saved choice |
| `?tab=` | `?tab=matches` | Open on `explain`, `matches`, `cheat` or `snippets` |

| Build variable | Default | Purpose |
| --- | --- | --- |
| `BASE_PATH` | `/regex-lab/` | Base URL for `vite build` and `vite preview` (`./` for a portable build) |

## Screenshots

| Dark | Light |
| --- | --- |
| ![Explain, dark](docs/screenshots/home-dark.png) | ![Explain, light](docs/screenshots/home-light.png) |
| ![Matches and groups](docs/screenshots/matches-dark.png) | ![Cheat sheet](docs/screenshots/cheatsheet-light.png) |

<p align="center">
  <img src="docs/screenshots/mobile-dark.png" width="260" alt="Mobile, dark" />
  &nbsp;&nbsp;
  <img src="docs/screenshots/mobile-light.png" width="260" alt="Mobile, light" />
</p>

## Architecture

```
src/
├── App.tsx                 # signals, memos, URL sync, theme, tabs
├── App.css / styles.css    # layout + design tokens (dark/light, 6 group colors)
├── components/
│   ├── Highlighter.tsx     # textarea + aligned highlight layer (scroll-synced)
│   └── Panels.tsx          # ExplainTree, MatchesTable, CheatSheet, Snippets
└── lib/                    # framework-free, unit-tested
    ├── parser.ts           # tokenizer + recursive-descent parser → positioned AST
    ├── explain.ts          # AST → nested plain-English explanation
    ├── matcher.ts          # guarded matching, group indices, segments, replace
    └── store.ts            # examples, snippets, cheat sheet, URL state codec
```

The AST supports alternation, sequences, capturing, named and non-capturing groups, all four lookarounds, greedy and lazy quantifiers (`* + ? {n} {n,} {n,m}`), character classes with ranges, negation and escapes, `\d \w \s` and their negations, `\b \B`, anchors, numbered and named backreferences, `\xHH`, `\uHHHH` and `\u{…}`, `\cX`, control escapes and `\p{…}`. Every node keeps its `start` and `end` offsets, which is how each explanation line knows its pattern slice.

## Development & tests

```bash
npm run lint        # ESLint + eslint-plugin-solid
npm run typecheck   # tsc --noEmit
npm test            # Vitest: 57 tests
npm run build       # dist/
npm run preview     # http://localhost:4303/regex-lab/
```

What the tests cover:

- **Parser**: every construct, 13 syntax errors, and agreement with the JS engine on a set of valid patterns.
- **Explainer**: exact output for real patterns.
- **Matcher**: groups and indices, empty-match progress, the astral `u` step, the match cap and the time budget.
- **Store and examples**: state round-trips through the URL, snippet storage, and every built-in example matching its sample text.
- **App**: renders the whole Solid app in jsdom.

## Roadmap

- [ ] Highlight the matching part of the test text when hovering a group
- [ ] Railroad diagram view of the AST
- [ ] Unit-test mode: a list of strings that must or must not match
- [ ] Export as JavaScript, Python or Go code

## License

[MIT](LICENSE) © Ivailo Ivanov
