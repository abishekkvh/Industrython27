-- ============================================================================
-- Update official_resources with static Starter Kit template paths
-- ============================================================================

UPDATE public.official_resources
SET
  format_label = 'DOCX',
  title = 'Idea Submission Template & Reference Format',
  description = 'Official editable template for problem framing, architecture, testing evidence & AI disclosures.',
  public_url = '/resources/Industrython_2027_Idea_Submission_Template.docx',
  filename = 'Industrython_2027_Idea_Submission_Template.docx',
  updated_at = now()
WHERE resource_key = 'guidelines_pdf';

UPDATE public.official_resources
SET
  format_label = 'PPT / PPTX',
  title = 'Editable Presentation Template',
  description = 'Jury-ready slide deck layout for your 24-hour prototype pitch and demo walkthrough.',
  public_url = '/resources/PPT.pptx',
  filename = 'MEPCO-INDUSTRYTHON-2027-Presentation-Template.pptx',
  updated_at = now()
WHERE resource_key = 'template_pptx';
