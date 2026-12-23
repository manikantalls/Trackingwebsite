# Project memory

## Product intent & audience

- Shipment/supplier tracking dashboard built with Vite + React + Tailwind CSS + Lucide React icons.
- Users search suppliers by name and view shipment data tracked by CW week, booking number, vessel, ETS/ETA dates, container, and status.
- Updates can arrive via an automated process (`update-shipment-week`) as well as user edits; records can also be added manually via an "Add Shipment" flow or via import/batch processes.
- Audience: logistics/trade professionals managing supplier shipment records.

## Brand personality & voice

- Tone: direct, technical, problem-solving; explain what changed and why without preamble.

## Visual design & UX direction

- Dashboard with supplier search box providing deduplicated autocomplete suggestions.
- Tailwind CSS for styling; Lucide React for icons; no additional UI/theme/icon packages.

## Decisions, constraints & rationale

- **Case-insensitive dedup for search suggestions**: applied at suggestion-generation level so near-duplicate names can't recur from future imports; genuinely distinct companies remain separate.
- **Automation CW matching**: normalization recognizes sub-week variants (`49 (2)`, `49/1`, `CW49/2`) — but caused over-matching: an update intended for one shipment applied to *all* CW 49 rows.
- **Rollback performed**: pre-14:20 values restored for duplicate rows and the `49/1` row; the intended shipment (`49 (2)`) retained new values.
- **Known data gap**: the `49/1` row's container was overwritten with no prior value on record — awaiting user input.
- Duplicates are a functional liability: any CW-based bulk update hits them too. Deletion offered; awaiting go-ahead.
- **No audit trail**: the data model stores no created-by/updater field, so record authorship can't be attributed after the fact; only creation timestamps exist. Manual "Add Shipment" records have a distinctive timestamp-style ID, while batch-imported duplicates share identical timestamps — timestamps can infer origin (manual vs import) but not the person.
- `.bolt/prompt` contains authoritative global instructions (JSX + Tailwind + Lucide React only; production-quality, non-cookie-cutter designs) — not restated here.

## Open questions & assumptions

- ~27 duplicate rows under CW `49 (1)` (same booking) pending cleanup confirmation.
- Correct container value for the `49/1` row unknown — user may supply it.
- Root cause of duplicates (imports inserting instead of updating on booking number) not yet fixed — needs update-vs-insert rule.
- Consider adding created-by/updated-by fields to records for future attribution.
- Bulk updates: need decision on scoping updates to a single shipment (e.g., booking + container) rather than CW-wide.
- Supplier name normalization at import assumed not implemented; dedup exists only at suggestion level.
- Schema/backend not fully explored; unclear whether other entities exist beyond suppliers/shipments.