# Changelog

All notable changes to this project are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.0] - 2026-12-01

### Added
- Click any line of the explanation to select that part of the pattern (explanation nodes now carry pattern offsets).

## [1.0.0] - 2026-12-01

### Added
- Live regex tester with match highlighting and selection.
- A custom recursive-descent regex parser and a plain-English explanation tree.
- Matches and capture-groups table with positions and named groups.
- Replace preview with `$1`, `$<name>`, `$&` and `$$`.
- Flag toggles (g i m s u y) with descriptions.
- Syntax errors reported with a caret, plus a match-count and time guard.
- Cheat sheet with click-to-insert, saved snippets and built-in examples.
- Shareable URL state, dark and light themes, and a responsive layout.
- CI (ESLint, tsc, Vitest, build), GitHub Pages deployment and tagged releases with a portable zip.

[Unreleased]: https://github.com/IvanowGG/regex-lab/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/IvanowGG/regex-lab/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/IvanowGG/regex-lab/releases/tag/v1.0.0
