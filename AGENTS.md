# BarRivals project guide

BarRivals is a private sports predictions and trivia app for a small group. Version 0.1 is an installable local demo. David is the sole administrator. Keep the demo usable with Node 24, npm, and zero service credentials. Preserve the `/BarRivals/` Vite base path and keep the GitHub Pages workflow compatible with `npm ci`.

## Project structure

- `src/game.ts` owns the game rules, acceptance ordering, deadlines, play resolution, trivia scoring, standings, and head-to-head records. Keep these rules independent of React so they can be tested with fixed clocks.
- `src/demo.ts` owns initial demo data and browser persistence. The React UI in `src/App.tsx` checks the simulated actor against current state before applying an action. In browsers supporting Web Locks, writes from demo tabs serialize and reread the persisted state under the lock.
- `public/` holds offline assets, manifest and the service worker template. `scripts/precache.mjs` fingerprints and precaches the production build. The preview server is the entry point for PWA verification.
- `tests/game.test.mjs` covers acceptance limits and deadlines, result inversion and overlapping outcomes, corrections, and trivia deadlines and scoring.
- Private Vite mode loads `src/PrivateApp.tsx` after a separate entry check and uses `supabase/functions/nfl-live/` for NFLMeta. Keep the default production and GitHub Pages builds credential-free. Only David’s verified Supabase user may read the feed through the function.

## Requirements to preserve

- David alone starts and ends games, locks NFL plays, confirms outcomes, corrects scores, issues invitations, and manages membership.
- Accepting a challenge takes the opposing position and consumes one slot. Locking the play or reaching the challenge deadline stops acceptance. Confirming a locked play scores every accepted slot once, and can include more than one outcome.
- Standings are game-scoped. Keep completed games immutable and start new games at zero. Keep the interface touch-friendly and usable at mobile widths. Maintain reduced-motion support and visible keyboard focus.
- Live data may prefill a locked play’s outcomes after David picks the matching feed entry. Keep locking and confirmation manual. Keep feed credentials server-side and preserve the manual result path when feed data is missing or provisional.

## Future Supabase adapter

`supabase/001_future_schema.sql` is a starter schema for Auth-backed members, single-use invitations, game and play records, challenge acceptances, trivia, audit corrections, final standings, and in-app notifications. It enables row-level security with access closed. The local demo never calls it.

Provision David’s owner row against his Auth user through a trusted migration. Before enabling real users, add authenticated read policies for approved members, recipient-scoped notification reads, and transactional RPCs that resolve the actor from Auth. Keep owner actions server-authorized and revoke direct client writes. The future adapter should replace browser persistence, not change the rules in `src/game.ts`.

- Issue cryptographically random invitations and persist token hashes server-side. Redeem once by atomically consuming an unexpired token and creating a pending profile. Only the owner can approve it.
- Serialize acceptance with play locking and result confirmation by locking the active game and play rows in a fixed order, then the challenge row. Reject duplicate, author, ineligible, late, locked, and over-capacity entries before writing an acceptance. Use server time and transactionally write result and notification changes.
- Reveal trivia answers after server-determined round closure. Scope Realtime subscriptions to approved members and use Presence for online status. Use authenticated, server-controlled access for all private game data.

Run `npm test` and `npm run build` after changes. Confirm Pages assets load under the configured base and smoke-test David plus a regular member.
