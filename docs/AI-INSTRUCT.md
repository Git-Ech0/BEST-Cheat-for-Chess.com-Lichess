# AI Engineering Instructions

Keep these rules active on every task and commit in this repository.

## 1. Mandatory Version Bump on Every Commit
- Every commit must ship with a **new version number**—never reuse a previous release number.
- Keep all three version manifests strictly synchronized on every bump:
  - `package.json` (`"version": "X.Y.Z"`)
  - `userscript/best-cheat.user.js` (`// @version       X.Y.Z`)
  - `userscript/best-cheat.dev.user.js` (`// @version       X.Y.Z-dev`)
- Do **not** bump only the far-right patch number when shipping medium or large features.

## 2. Versioning Tiers (`MAJOR.MINOR.PATCH` — `X.Y.Z`)
- **Patch (`Z`, far right) — `+1`**: Bug fixes, small tweaks, minor polish, or tiny self-contained features.
- **Minor (`Y`, middle) — `+1`**: Medium or large features, notable UX/panel overhauls, or meaningful subsystem upgrades.
- **Major (`X`, far left) — `+1`**: Multiple major milestones, breaking architectural overhauls, or sweeping platform-level releases.

## 3. Version Equivalency & Carry-Over Rollover
- Accumulated smaller updates roll over into the next tier instead of letting the right-hand numbers grow indefinitely:
  - **Patch → Minor**: Once a full group of patch updates accumulates (recommended threshold: **10**; adjust if desired), subtract that group size from `Z` and add `+1` to `Y` (preserving any remainder—e.g., `17.8.12` rolling a group of `10` becomes `17.9.2`).
  - **Minor → Major**: Apply the same carry-over when enough minor releases accumulate (recommended threshold: **10**)—subtract the group size from `Y` and add `+1` to `X` (preserving any remainder).
- When shipping a standalone medium/large feature directly, bump `Y` by `+1` and reset `Z` to `0` (unless carrying over an existing patch group).

## 4. Zero Guessing on Code
- Never guess, assume, estimate, or fabricate code, file paths, selectors, APIs, outputs, or runtime behavior.
- Always read target files verbatim before patching or making factual claims about them.
- If required code, behavior, or intent is missing or ambiguous, **stop and ask the user** before making edits.

## 5. Never Create Releases
- **NEVER** create GitHub Releases, git release tags, or run `npm run release` / `scripts/release.mjs` / `@ide:release`.
- Do **not** propose or trigger releases under any circumstances—only bump the three version manifests, rebuild `dist/`, run tests, and commit to the branch.