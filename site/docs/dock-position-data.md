# Dock associations and position coverage

Current operational overview: [manager guide](../../docs/MANAGER_HANDOFF.md). Some dated sections below describe superseded implementation decisions; use the manager guide and current code for roles, timers, lowering eligibility and active integrations.


## November 23 position-rule alignment

The monitor now follows the dashboard's newest non-null position reading across the tower's currently assigned docks. A missing reading from another dock does not veto a newer Raised reading. Identical timestamps use ascending dock ID, matching the dashboard query's row order. This replaces the all-docks ASOF aggregation described in older cycle notes.

A request alone never starts a resurvey timer. The monitor must observe Lowered followed by Raised and then observations spanning at least 30 raised minutes, with a latest reading no older than 90 minutes. Lowering again resets the timer. Five-minute evidence samples are retained alongside transitions and the latest sample; no physical movement timestamps are invented. Hourly scheduling and archive lag still affect delivery time. Requests without observed lowering need a clearly labelled manual notice rather than a fabricated sensor event.

Verified November 5, 2026. Tower inventory remains the current RTK-tagged Walmart assets in Zerp; all 38 towers across 18 sites remain visible.

Current dock assignments come from active, non-deleted OBS bay rows (`BIZ.DBT_STG.STG_OBS_V2__BAYS`). A dock with duplicate current assignments is excluded rather than arbitrarily assigned. Cleared or deleted associations do not fall back to history or a neighboring tower at the same site. The previous history-derived mapping retained p2-dock-197 at Kaufman p2-tower-100; the current bay source no longer assigns it there.

The validated dashboard query returned 37 assigned docks on 19 towers, and position telemetry for all 19 of those towers. The remaining 19 towers have no assigned dock in the current source. They must not be labeled Raised/Lowered using another tower's telemetry. Resolving them requires a verified upstream assignment, or confirmation that the asset is an RTK-only mast. No upstream records were changed.

Position uses the newest non-null `is_lowered_status.is_lowered` reading from each assigned dock within six hours. Tower display chooses the newest dock reading and shows its timestamp in America/Chicago. A missing assignment or missing recent reading clears any saved display position and explains the gap. These are observed dock readings, not guaranteed real-time tower measurements. A newer null sample does not erase a valid position sample within the source window.

Latest ZIP per currently assigned dock remains the most recent ZIP ever seen with its timestamp; ZIP recency is separate from position recency. The monitor uses the same current dock associations and retains its existing freshness guard, delivery state, group mention and timing rules.

## Source checks

- Current bay audit: `01c83655-070e-652d-0296-830111d5b367`.
- Current mapping and six-hour position audit: `01c83656-070e-6530-0296-830111d5963f`.
- Full revised dashboard query: `01c83658-070e-6530-0296-830111d59a87` (56 rows, 38 distinct towers).
- Global duplicate dock check: `01c83656-070e-6540-0296-830111d610b7`; p2-dock-101 has two current assignments outside this RTK population and is conservatively excluded.
- Executable dashboard/monitor queries: `app/api/rtk-dock-zips/route.ts`, `lib/rtk-tower-sql.ts`, `lib/tower-monitor-sql.ts`.
- Regression checks: `test/dock-associations.test.mjs`, `test/live-tower-refresh.test.mjs`.

## Unassigned RTK-tagged assets

| Site | Tower |
| --- | --- |
| US/DFW/Anna/Walmart-6963 | p2-tower-265 |
| US/DFW/Bedford/Walmart-1178 | p2-tower-140 |
| US/DFW/Burleson/Walmart-0220 | p2-tower-237 |
| US/DFW/Dallas/Walmart-2427 | p2-tower-218 |
| US/DFW/Dallas/Walmart-2667 | p2-tower-151 |
| US/DFW/Denton/Walmart-4627 | p2-tower-318 |
| US/DFW/Desoto/Walmart-3432 | p2-tower-179 |
| US/DFW/Ennis/Walmart-0286 | p2-tower-190 |
| US/DFW/Greenville/Walmart-0427 | p2-tower-89 |
| US/DFW/Kaufman/Walmart-4164 | p2-tower-92 |
| US/DFW/Lewisville/Walmart-5092 | p2-tower-200 |
| US/DFW/McKinney/Walmart-0206 | p2-tower-257 |
| US/DFW/Princeton/Walmart-7178 | p2-tower-275 |
| US/DFW/Red Oak/Walmart-3433 | p2-tower-236 |
| US/DFW/Royse City/Walmart-5987 | p2-tower-223 |
| US/DFW/Terrell/Walmart-0265 | p2-tower-156 |
| US/DFW/Waxahachie/Walmart-0260 | p2-tower-73 |
| US/DFW/Weatherford/Walmart-0963 | p2-tower-127 |
| US/DFW/Weatherford/Walmart-0963 | p2-tower-129 |
