-- ====================================================================
-- MIGRATION: Add NFC Card-Tap Attendance & Card Linking Support
-- Run this in your Supabase SQL Editor:
-- ====================================================================

-- 1. Add NFC card columns to `cadets` table
ALTER TABLE cadets ADD COLUMN IF NOT EXISTS card_uid VARCHAR(50) UNIQUE;
ALTER TABLE cadets ADD COLUMN IF NOT EXISTS card_linked_at TIMESTAMPTZ;
ALTER TABLE cadets ADD COLUMN IF NOT EXISTS card_linked_by VARCHAR(100);

-- Create index on card_uid for fast tap lookups
CREATE INDEX IF NOT EXISTS idx_cadets_card_uid ON cadets(card_uid);

-- 2. Add method, marked_by, and session columns to `attendance_records` table
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS method VARCHAR(20) DEFAULT 'qr';
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS marked_by VARCHAR(100);
ALTER TABLE attendance_records ADD COLUMN IF NOT EXISTS session VARCHAR(100);

-- 3. Backfill existing records:
-- - Default method to 'qr' for all past records
-- - Default session to date for existing records where session is null
UPDATE attendance_records SET method = 'qr' WHERE method IS NULL;
UPDATE attendance_records SET session = date WHERE session IS NULL;

-- 4. Enforce unique constraint so duplicate taps never create duplicate attendance for the same cadet in a session
CREATE UNIQUE INDEX IF NOT EXISTS idx_attendance_records_cadet_session ON attendance_records (reg_no, session);

