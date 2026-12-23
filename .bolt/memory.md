# Project memory

## Product intent & audience

- Shipment/supplier tracking dashboard built with Vite + React + Tailwind CSS + Lucide React icons.
- Users search suppliers by name and view shipment data tracked by CW week, booking number, vessel, ETS/ETA dates, container, and status.
- Updates can arrive via an automated process (`update-shipment-week`) as well as user edits.
- Audience: logistics/trade professionals managing supplier shipment records.

## Brand personality & voice

- Tone: direct, technical, problem-solving; explain what changed and why without preamble.

## Visual design & UX direction

- Dashboard with supplier search box providing deduplicated autocomplete suggestions.
- Tailwind CSS for styling; Lucide React for icons; no additional UI/theme/icon packages.

## Decisions, constraints & rationale

- **Case-insensitive dedup for search suggestions**: applied at suggestion-generation level so near-duplicate names can't recur from future imports; genuinely distinct companies (e.g., different Knipping entities) remain separate.
- **Automation CW matching**: normalization now recognizes sub-week variants (`49 (2)`, `49/1`, `CW49/2`) — but this caused over-matching: an update intended for one shipment applied to *all* CW 49 rows, overwriting duplicates and the `49/1` row.
- **Rollback performed**: pre-14:20 values restored for the duplicate rows and the `49/1` row (dates known from history); the intended shipment (`49 (2)`) retained the new values.
- **Known data gap**: the `49/1` row's container was overwritten and no prior value is on record — awaiting user input to restore.
- Duplicates are now a functional liability: any CW-based bulk update hits them too. Deletion of duplicates recommended and offered; awaiting user go-ahead.
- `.bolt/prompt` contains authoritative global instructions (JSX + Tailwind + Lucide React only; production-quality, non-cookie-cutter designs) — not restated here.

## Open questions & assumptions

- ~27 duplicate rows under CW `49 (1)` (same booking) still pending cleanup confirmation.
- Correct container value for the `49/1` row unknown — user may supply it.
- Root cause of duplicate rows (imports inserting instead of updating on booking number) not yet fixed — likely needs update-vs-insert rule.
- Supplier name normalization at import assumed not implemented; dedup exists only at suggestion level.
- Schema/backend not fully explored; unclear whether other entities exist beyond suppliers/shipments.
- Bulk updates: need decision on scoping updates to a single shipment (e.g., by booking + container) rather than CW-wide, to avoid repeat over-writes.