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

The demo simulates presence, notifications, and permissions with browser storage. Tabs on the same origin share demo data, and each tab has its own selected identity. Real sign-in, private access, and cross-device multiplayer are future Supabase work. The Pages build contains only demo data. Use sample information when testing.

## Deployment

The workflow runs tests and builds the site for `/BarRivals/`. When the repository is ready for deployment, set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. The workflow runs on pushes to `main` and can also be started manually. GitHub Pages availability for a private repository depends on the repository’s existing GitHub plan. The demo uses no paid services, and is runnable locally without an account or credentials.

See [AGENTS.md](AGENTS.md) for the application structure and future Supabase design.
