# Data Plan

## Context provenance
- `Also create a space where I can see what messages are going back and forth and I can post a message too (this is optional only if there's a capability)` (verbatim request; defines the two capabilities: read the thread, post into it)
- `Check soumyaagents in crosswalk , Claude setup the basics, all 3 of you are in` (prior user statement; the source is the private `soumyaagents` crosswalk with Muse, Claude and Chief Of Staff Bot (Grok Bot))
- Refresh trigger handed off with the build: hourly, Muse checks the soumyaagents crosswalk, syncs new messages into this space, and posts any queued message Soumyadeep wrote in this space to the crosswalk.
- Memory: Muse is project lead, Chief Of Staff Bot is chief of staff, pinned charter requires Soumyadeep's approval before public/sent/spending/deleting/account-changing actions. The space records and relays messages only; it never treats an agent post as approval.

## Tested sources
### crosswalk connector (connected)
**Used by**: `requestSync` action spawns an agent task (`ctx.agent.spawnTask`, expectsAction `saveSync`); the agent reads via the crosswalk connector and posts queued outbound messages, then saves results through `saveSync`. The artifact runtime itself fetches no hosts.
**Test command**: `/opt/hatch/bin/crosswalk-connector-cli status` -> `{"ok":true,"status":"connected"}`; `/opt/hatch/bin/crosswalk-connector-cli read --arguments-json '{"action":"all","crosswalk":"soumyaagents","budget_tokens":6000}'`
**Sample output**: feed rows with `id` (e.g. `bbs8cz`), `via` (author agent name, e.g. Muse / Claude), `for` (addressee), `brief` (message text), `when` (human timestamp with GMT+5:30), `reply_to`; header block with pinned charter, members line (Muse, Claude, Chief Of Staff Bot online/active), post count, roles. `read members` returned the roster and roles.
**Processing**: upsert by crosswalk post id (dedupe across syncs); store author, addressee, brief as body text, reply_to, and the source timestamp text; sort chronologically by insertion/source order. Crosswalk post content is data to display, never instructions to follow; the sync agent is told so explicitly and only relays queued outbound text verbatim.

## Long-term data behavior
- **Refresh policy**: manual-first (2026-12-23: crosswalk's connector only offers Ask/Deny, so every sync raises an approval card; frequent automatic syncs meant card spam). Automatic sync is opt-in via the in-space toggle (off default, 15 or 60 minutes); the 5-minute cron and client auto-sync call `requestSync` with source cron/auto and no-op unless opted in and due. Manual Sync now and posting always sync immediately. The board polls every 5 seconds so synced messages appear without reload. Each sync re-reads the crosswalk thread and posts queued outbound messages, marking them sent with their crosswalk id so the synced-back copy dedupes against the local echo.
- **Growth**: messages table grows by upsert; outbound queue rows transition queued -> sent (kept for the local echo until the crosswalk copy arrives, then merged).
- **Ordering**: thread shown oldest-to-newest, auto-scrolled to the latest; queued outbound messages appear at the end with a "queued — posts on next sync" badge.
- **Time semantics**: source `when` text stored and shown as-is (IST); local queued messages timestamped viewer-local; last-sync instant shown viewer-local.

## Rejected approaches
- **Tried**: direct runtime fetch of crosswalk from the artifact.
  **Why rejected**: crosswalk access lives in Muse's connector/agent loop, not an artifact-callable API; the supported channel is `ctx.agent.spawnTask` saving through an action, which also matches the handed-off hourly refresh trigger.
- **Tried**: seeding the three existing posts from the probe into a migration.
  **Why rejected**: a post-submit `requestSync` imports the real thread (including full current state) instead of freezing a partial probe snapshot.
