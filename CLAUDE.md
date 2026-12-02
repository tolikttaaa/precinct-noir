# Precinct Noir: notes for Claude and other AI agents

A Jackbox-style hidden-identity deduction party game. The TV shows the board; players act from phones and laptops.

**Read first**
- [docs/STATUS.md](docs/STATUS.md): what's done, what's next, and how to resume. Update it in every milestone PR.
- [CHANGELOG.md](CHANGELOG.md): what each release changed, for players, with pictures. Every user-visible PR adds
  its lines under **Unreleased**, with screenshots in `docs/changelog/unreleased/` (JPEG, at most 1600 px wide). On
  release the owner, or an agent asked to release, renames the section to the version and the folder with it, and
  attaches the browser-game videos (`e2e/videos/*.mp4`, from `npm run video`) to the GitHub release.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): decisions, architecture, milestones M0–M11, engine design.
- [docs/RULES.md](docs/RULES.md): the rules, which are also the engine spec. Edge-case IDs (`KI-2`, `FM-6`…) are pinned by tests.
- [docs/PROTOCOL.md](docs/PROTOCOL.md): the HTTP API and WebSocket protocol, close codes and room rules.
- [docs/SECURITY.md](docs/SECURITY.md): abuse limits, Turnstile, origin checks, CSP and log privacy.
- [docs/DESIGN.md](docs/DESIGN.md): the look (tokens, type, layouts) and the UI rules to keep.
- [docs/HOSTING.md](docs/HOSTING.md): the hosting contract for the home server. Only published releases deploy ([RUNBOOK §5](docs/RUNBOOK.md)).
- [docs/RUNBOOK.md](docs/RUNBOOK.md): one-time server and credential steps. The repo owner runs these, not agents.

## Hard rules
- **Original identity only.** Implement mechanics only. Never use "Noir" as the game's title, or the original game's characters, art, mode names or rulebook text.
- **`reference/`** holds copyrighted PDFs locally. Never commit it, and never copy text from it.
- **`engine/` is pure Kotlin.** kotlinx.serialization only: no Spring, no IO, no clock, no `kotlin.random`. All randomness goes through `Rng`.
- **The server is authoritative.**
  - Clients receive per-viewer projections only. Hidden information must never reach a viewer who may not see it.
  - The server sends i18n keys and params, never prose.
- **Tests ship with the code.** Coverage is ~100% and CI enforces floors (JVM: Kover on the JaCoCo engine, 90% lines / 85% branches,
  aggregated over `:engine` and `:server`; web: Vitest V8, 95% lines/statements/functions and 90% branches). Never lower
  a floor to make a build pass. Write the missing test instead.
- **Git:** one feature branch + PR per milestone. Never push to `main`. Merging doesn't deploy: the owner publishes a
  release (a `vX.Y.Z` tag on `main`), and that deploys to production. Never create, move or delete release tags.

## Commands
Toolchain: JDK 25 (the Gradle daemon is pinned in `gradle/gradle-daemon-jvm.properties`) and Node 24.

| What | Command |
|---|---|
| All JVM tests + coverage gate (server tests need Docker for Testcontainers) | `./gradlew check` |
| JVM coverage report (`build/reports/kover/html/index.html`) | `./gradlew koverHtmlReport` |
| Local database | `docker compose -f compose.dev.yaml up -d` |
| Run server (dev profile, port 8080) | `./gradlew :server:bootRun` |
| Run web client (http://localhost:5173, proxies `/api`, `/ws`, `/actuator`) | `cd web && npm run dev` |
| Web checks (coverage report in `web/coverage/`) | `cd web && npm run format:check && npm run lint && npm run typecheck && npm run test:coverage && npm run build` |
| Production image | `docker build -t precinctnoir:dev .` |
| Browser games, a TV, a laptop and a phone (`e2e/`; needs Docker; `E2E_CHANNEL=chrome` uses your Chrome) | `cd e2e && npm ci && npm run stack:up && npm test` (then `npm run stack:down`) |
| The same, slowed down and saved as `e2e/videos/<game>.mp4` (needs ffmpeg) | `cd e2e && npm run video` |
| Regenerate `web/src/protocol/generated.ts` after changing protocol, view or event types (`check` fails while stale) | `./gradlew :server:generateProtocol` |

## Engine conventions
- New modes extend `FlowMode` (see `modes/killerinspector/ShadowDuel.kt`) and register in `ModeRegistry`.
- Tests use the shared fixtures in `engine/src/testFixtures` (`BoardAscii`, `Arbs`, `playout`/`replay`, `CardLedger`). Each mode needs rule tests per action and per edge-case ID, scenarios, random-playout invariants, non-interference (leak) tests and a golden snapshot.
- Changing a mode's persisted JSON shape means bumping its `schemaVersion` and adding a `Migration`; the golden test fails until you do.
