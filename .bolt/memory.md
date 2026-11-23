# Project memory

## Product intent & audience

- Shipment/supplier tracking dashboard built with Vite + React + Tailwind CSS + Lucide React icons.
- Users search for suppliers by name and view associated shipment counts/data.
- Audience: logistics/trade professionals managing supplier shipment records.

## Brand personality & voice

- Tone: direct, technical, problem-solving.
- Explanations focus on what changed and why, avoiding unnecessary preamble.

## Visual design & UX direction

- Dashboard interface with a search box providing autocomplete/suggestions for supplier names.
- Suggestions deduplicated and displayed as user types.
- Tailwind CSS for all styling; Lucide React for icons.
- No additional UI/theme/icon packages beyond the stack defaults.

## Decisions, constraints & rationale

- **Case-insensitive dedup for search suggestions**: Supplier names stored with differing capitalization (e.g., `KNIPPING...` vs `Knipping...`) caused duplicate entries. Fix applied at suggestion-generation level so near-duplicates can't recur from future imports.
- **Data merge for stray records**: A single shipment record under a non-standard capitalization was merged into the canonical supplier name rather than kept as a separate entity.
- **Genuinely different companies remain separate**: e.g., `KNIPPING-AUTOMOTIVE S.A. de C.V.` and `Knipping Kunststofftechnik GmbH` are distinct entities and should not be merged.
- `.bolt/prompt` contains authoritative global instructions (JSX + Tailwind + Lucide React only; production-quality, non-cookie-cutter designs).

## Open questions & assumptions

- Database backend type and schema not fully explored; inferred to store supplier names and shipment records.
- It is assumed supplier name normalization at import time is not yet implemented — dedup currently handled only at search-suggestion level.
- Unclear whether there are other entities beyond suppliers and shipments (e.g., products, routes, dates).
- No confirmation yet on whether bulk data imports are the source of casing inconsistencies.