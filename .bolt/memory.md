# Project memory

## Product intent & audience

- Shipment/supplier tracking dashboard built with Vite + React + Tailwind CSS + Lucide React icons.
- Users search for suppliers by name and view associated shipment data; shipments tracked by CW week, booking number, vessel, ETS/ETA dates, container, and status.
- Updates to shipments can arrive via an automated process (automation `update-shipment-week`) rather than only manual edits.
- Audience: logistics/trade professionals managing supplier shipment records.

## Brand personality & voice

- Tone: direct, technical, problem-solving.
- Explanations focus on what changed and why, avoiding unnecessary preamble.

## Visual design & UX direction

- Dashboard interface with a search box providing autocomplete/suggestions for supplier names; suggestions deduplicated as user types.
- Tailwind CSS for all styling; Lucide React for icons; no additional UI/theme/icon packages.

## Decisions, constraints & rationale

- **Case-insensitive dedup for search suggestions**: Supplier names stored with differing capitalization caused duplicates; fix applied at suggestion-generation level so near-duplicates can't recur from future imports.
- **Genuinely different companies remain separate**: e.g., `KNIPPING-AUTOMOTIVE S.A. de C.V.` vs `Knipping Kunststofftechnik GmbH` are distinct entities.
- **Automation CW matching bug fixed**: `update-shipment-week` previously matched CW values only exactly (`49`, `CW49`), silently doing nothing for sub-week variants like `49 (2)`. Matching logic now normalizes/recognizes variants such as `49 (2)`, `49/1`, `CW49/2`.
- **Manual data correction applied**: One shipment row (booking 459HA1697325, MSC UNITED VIII, container MSDU8300365, status Departed) had stale dates; corrected directly to ETS 17.12.2026 / ETA 05.01.2027.
- `.bolt/prompt` contains authoritative global instructions (JSX + Tailwind + Lucide React only; production-quality, non-cookie-cutter designs) — not restated here.

## Open questions & assumptions

- ~27 duplicate rows share booking 459HA1697325 under CW `49 (1)`; cleanup pending user confirmation.
- Database schema/backend not fully explored; inferred to store suppliers and shipments with CW, booking, vessel, dates, container, status.
- Source of duplicate rows per booking (imports creating new records instead of updating) not yet fixed — likely needs an update-vs-insert rule on booking number.
- Supplier name normalization at import time assumed not implemented; dedup only at suggestion level.
- Unclear whether other entities exist beyond suppliers/shipments (products, routes).
- No confirmation that bulk imports are the source of casing inconsistencies.