UPDATE public.event_settings
SET
  event_name = 'Mepco TechSprint',
  updated_at = now()
WHERE id = 1;

UPDATE public.official_resources
SET
  filename = 'Mepco-TechSprint-Presentation-Template.pptx',
  updated_at = now()
WHERE resource_key = 'template_pptx';
