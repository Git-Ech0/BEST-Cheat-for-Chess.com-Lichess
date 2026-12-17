# Contributing

Thanks for helping improve **BEST Cheat for Chess.com & Lichess**!

## Development Setup

Requires **Node.js >= 18** with zero third-party `npm` dependencies.

1. Edit source modules under `src/` (never edit files inside `dist/` by hand).
2. Rebuild compiled chunks after making changes:
   ```bash
   npm run build
   ```
3. Verify bundle synchronization and run all tests:
   ```bash
   npm run build:check
   npm test
   ```
4. For live testing in your browser without pushing commits:
   ```bash
   npm run dev
   ```
   Install `userscript/best-cheat.dev.user.js` in Tampermonkey/Violentmonkey while developing, and disable the production loader script.

## Code Guidelines
- Keep `dist/*.js` **unminified and human-readable** (`scripts/build.mjs`) for GreasyFork compliance.
- Follow `.editorconfig` formatting (UTF-8, LF line endings, 4-space indentation in `src/`).
- Add tests under `tests/` for new bug fixes or `ChessMini` / engine lifecycle logic.
