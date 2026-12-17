# Security Policy

## Reporting a Vulnerability or Credential Exposure

If you discover a security vulnerability, XSS vector, CSP bypass issue, or accidental credential exposure in this repository:

1. **Do not open a public GitHub issue.**
2. Use GitHub's **Private Vulnerability Reporting** under the **Security -> Advisories** tab (once enabled on the repository), or contact the maintainer via [Discord](https://discord.gg/Er5uRRpjmq).
3. Include steps to reproduce and the affected file/module path under `src/`.

## Scope Notes
- All distributed `@require` bundles under `dist/` are intentionally unminified, readable JavaScript compiled directly from `src/` via `scripts/build.mjs` and verified in CI (`npm run build:check`).
- Local engine binaries (`.wasm`, `.onnx`) are downloaded only from the configured CDN/local-server mirrors and stored locally in the browser's IndexedDB.
