-- ============================================================================
-- Remove suggested tech stack text from problem_statements
-- ============================================================================

UPDATE public.problem_statements
SET mix = ''
WHERE id IN (19, 20, 21, 22)
   OR mix ILIKE 'Suggested stack%';
