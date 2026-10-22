/*
# Add container grouping to delay alerts

1. New Columns
   - `shipments.container_alert_sent_at` (timestamptz, nullable) — tracks when a
     container-grouped delay alert was last sent for the container this shipment
     belongs to. Used by the auto-cron job to avoid re-sending for the same container.
   - `alert_log.container` (text, nullable) — stores the container number that a
     container-grouped alert email was sent for, so the send history can show
     which container each email covered.

2. Modified Tables
   - `shipments` — added `container_alert_sent_at` column.
   - `alert_log` — added `container` column.

3. Security
   - No new tables. Existing RLS policies remain unchanged.
   - The `shipments` table already has admin-only CRUD policies; the new column
     inherits those policies automatically.
   - The `alert_log` table already has admin-only CRUD policies; the new column
     inherits those policies automatically.

4. Important Notes
   - The existing `alert_sent_at` column on `shipments` is preserved for backward
     compatibility but the new container-grouped logic uses `container_alert_sent_at`.
   - The default email templates in `alert_config` are updated to use the new
     container-level placeholders: {container}, {shipment_count}, {shipments_list}.
*/

-- Add container_alert_sent_at to shipments
ALTER TABLE shipments ADD COLUMN IF NOT EXISTS container_alert_sent_at timestamptz;

-- Add container column to alert_log
ALTER TABLE alert_log ADD COLUMN IF NOT EXISTS container text;

-- Update default templates to use container-level placeholders
UPDATE alert_config
SET subject_template = 'Shipment Delay Alert - Container {container}',
    body_template = 'Dear Team,

The following shipment(s) in container {container} are delayed ({shipment_count} shipment(s) affected):

{shipments_list}

Please take necessary action.

Regards,
LLS Mexico Team'
WHERE subject_template = 'Shipment Delay Alert - {booking} - {vessel}'
   OR body_template = 'Dear Team,

The shipment for CW{cw} (Booking: {booking}, Vessel: {vessel}) is delayed.

Reason: {remarks}
Transit time: {transit_days} days (ETS: {ets}, ETA: {eta})

Please take necessary action.

Regards,
LLS Mexico Team';
