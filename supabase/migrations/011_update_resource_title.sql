UPDATE public.official_resources
SET
  title = 'Idea Submission Template',
  updated_at = now()
WHERE resource_key = 'guidelines_pdf';
