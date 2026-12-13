# BarRivals

BarRivals 0.1.0 is a browser-based demo for a private group playing NFL predictions and trivia. The five demo players are David, Mike, Scott, Chris, and Jordan. David is the only simulated administrator.

## Run locally

Use Node.js 24 or later and npm.

```sh
npm ci
npm run dev
```

Open [the development server](http://localhost:5173/BarRivals/). The player menu in the top-right corner switches identities. The demo opens on a seeded NFL game and includes one finished game. Newly started games have zeroed records.

```sh
npm test
npm run build
npm run preview
```

Open [the production preview](http://localhost:4173/BarRivals/) to try installation and offline mode. The service worker registers in the production build. After the first online load, the installed app and local demo can work offline. On iPhone, open the preview or deployed site in Safari and use Share → Add to Home Screen. A phone requires an accessible HTTPS host for the service worker. For a fresh demo, clear site data for the preview origin.

## Try the demo

1. Open **Game** and post an NFL challenge. Choose a prediction, the challenger limit, and the acceptance window. Switch players to see a notification and accept the opposing position. The first eligible players who accept take the available slots.
2. Switch back to David and select **Lock play**. Confirm all outcomes that apply, such as **Pass** and **First down**. Every accepted slot counts as one head-to-head result. Accepted entries survive expiration and await confirmation. Empty expired or locked challenges score nothing.
3. Check overall and head-to-head records under **Standings**. David can adjust the live game’s scores and provide a reason. **End game** saves its final standings in **Recent games**.
4. With no game active, try a regular player to see the waiting screen. As David, choose an NFL matchup or enter one manually, or start **Trivia**. David advances the five questions. Each question closes after 20 seconds or when everyone answers. A correct answer is a win. A wrong or unanswered question is a loss. In trivia head-to-head, a correct player beats an incorrect or unanswered player, and equal results are ties.
5. Under **Club**, David can generate and revoke single-use QR invitations and approve or disable members. Use **Test invite** to redeem one in the browser that issued it. A redeemed invitation creates a pending identity. Game rosters are set when the host starts a game. Approval grants eligibility for the next game.

On Home and in the game room, **Gamecast** shows a simulated NFL score, clock, possession, down and distance, ball position, and first-down line. As David, lock the challenge, advance **Next demo play** and open **Confirm result** to try a suggested result without a provider account. In the game room and completed-game history, **Challenge history** lists the player who posted, each opponent, and the wins or losses from that challenge.

The demo simulates presence, notifications, and permissions with browser storage. Tabs on the same origin share demo data, and each tab has its own selected identity. Member authentication and shared cross-device game state are future Supabase work. The Pages build contains only demo data. Use sample information when testing.

## Private Live NFL

The separate private mode uses Supabase Auth to give David access to NFLMeta. Game state and the five player identities are still local to the browser. GitHub Pages continues to run the credential-free demo.

1. Activate an [NFLMeta Free API key](https://nflmeta.org/faq) for personal, noncommercial testing. Use it within NFLMeta’s request and row allowances.
2. Create a Supabase project and provision David as an email/password user under **Authentication → Users**. Copy his user UUID. The function checks that UUID against the verified Supabase session on every request.
3. Create a git-ignored `.env.nflmeta.local` file containing the following settings. Load the file as Supabase function secrets and deploy `nfl-live`.

   ```dotenv
   NFLMETA_API_KEY=your_nflmeta_key
   BARRIVALS_OWNER_ID=davids_supabase_user_uuid
   BARRIVALS_LIVE_ORIGIN=http://localhost:5174
   ```

   ```sh
   supabase secrets set --project-ref PROJECT_REF --env-file .env.nflmeta.local
   supabase functions deploy nfl-live --project-ref PROJECT_REF
   ```

4. Create a git-ignored `.env.private.local` containing only the project URL and publishable key from Supabase. The NFLMeta key belongs in the function secrets.

   ```dotenv
   VITE_SUPABASE_URL=https://PROJECT_REF.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_example
   ```

5. Run `npm run dev:private` and open [the private development app](http://localhost:5174/BarRivals/). Sign in as David. Start an NFL game using **Choose from NFLMeta**. For a production check, `npm run build:private` writes `dist-private/`, and `npm run preview:private` serves it on port 4175. Set the function’s `BARRIVALS_LIVE_ORIGIN` to the exact origin you use. Keep any private deployment on a separate origin from the public demo, since the public app's service worker controls its own origin and path.

Gamecast updates the score and situation for the linked NFLMeta game. The ball and first-down markers use NFLMeta’s reported situation and disappear when the position is unknown or stale. Lock the play manually before the snap. In **Confirm result**, select the NFLMeta entry that matches the play you watched. **Use suggested outcomes** fills the existing checkboxes. Review or change them before confirming. BarRivals remembers the linked play number to avoid recording the same entry twice in a game. The six most recent plays refresh every 30 seconds while the confirmation dialog is open and visible. Feed results are provisional. If an outcome is missing or the feed is unavailable, use the existing manual checkboxes.

## Deployment

The workflow runs tests and builds the site for `/BarRivals/`. When the repository is ready for deployment, set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. The workflow runs on pushes to `main` and can also be started manually. GitHub Pages availability for a private repository depends on the repository’s existing GitHub plan. The demo uses no paid services, and is runnable locally without an account or credentials.

See [AGENTS.md](AGENTS.md) for the application structure and future Supabase design.
