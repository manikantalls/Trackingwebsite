/*
# Add quantity_unit and package_unit columns to shipments

1. New Columns
- `shipments.quantity_unit` (text, NOT NULL, default '') — unit of measure for the quantity field (e.g. "PCS", "KG")
- `shipments.package_unit` (text, NOT NULL, default '') — unit of measure for the package field (e.g. "Pallet", "Carton")

2. Notes
- Both columns are optional text fields with empty-string defaults, matching the existing `quantity` and `package` columns.
- No RLS changes needed — the shipments table already has policies in place.
*/

ALTER TABLE shipments
  ADD COLUMN IF NOT EXISTS quantity_unit text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS package_unit text NOT NULL DEFAULT '';