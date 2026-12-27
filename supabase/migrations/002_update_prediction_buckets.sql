-- Additive migration: update prediction buckets to 0-5, 6-10, 11+
-- Safe & non-destructive: drops only the bucket CHECK constraint and recreates it.

ALTER TABLE public.predictions
  DROP CONSTRAINT IF EXISTS predictions_bucket_check;

ALTER TABLE public.predictions
  ADD CONSTRAINT predictions_bucket_check
  CHECK (bucket IN ('0-5', '6-10', '11+'));
