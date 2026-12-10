import type { EvalCriterion, OfficialResource, ProblemDomain, ProblemStatement } from '../types/database';

export const DOMAIN_ORDER: ProblemDomain[] = [
  'Civil',
  'Mechanical',
  'ECE',
  'EEE',
  'Biomedical',
  'Biotechnology',
  'CSE / IT / AI / DS',
];

export const DOMAIN_THEME_MAP: Record<
  ProblemDomain,
  { theme: string; glow: string }
> = {
  Civil: { theme: 'civil', glow: 'rgba(251, 191, 36, 0.14)' },
  Mechanical: { theme: 'mechanical', glow: 'rgba(251, 146, 60, 0.14)' },
  ECE: { theme: 'ece', glow: 'rgba(20, 184, 166, 0.13)' },
  EEE: { theme: 'eee', glow: 'rgba(132, 204, 22, 0.14)' },
  Biomedical: { theme: 'biomedical', glow: 'rgba(6, 182, 212, 0.14)' },
  Biotechnology: { theme: 'biotechnology', glow: 'rgba(16, 185, 129, 0.14)' },
  'CSE / IT / AI / DS': { theme: 'computing', glow: 'rgba(79, 70, 229, 0.13)' },
};

export const ALL_PROBLEMS: ProblemStatement[] = [
  {
    id: 1,
    domain: 'Civil',
    title: 'Improving Early Detection of Infrastructure Deterioration',
    context:
      'Infrastructure owners often rely on periodic inspections, manual observations and fragmented records to identify deterioration in buildings, bridges, roads and industrial structures. Small defects such as cracks, corrosion, water ingress or deformation may be missed, inconsistently documented or identified only after they become costly to repair.',
    challenge:
      'Develop a practical inspection-assistance solution that captures, classifies, maps and prioritizes visible defects or deterioration indicators. It may combine mobile imaging, sensors, computer vision, structured forms, GIS or a digital model. Demonstrate defect documentation, severity categorization, and location tagging and maintenance-priority recommendations. Explain limitations and expert-verification needs.',
    demo: 'Inspection app, defect-detection model, sensor demonstrator or mapped dashboard; sample defect records, classification logic and prioritization rationale.',
    mix: 'Smart Infrastructure: Civil + ECE + CSE/AI + EEE',
    is_active: true,
  },
  {
    id: 2,
    domain: 'Civil',
    title: 'Reducing Water Loss and Improving Water-Use Visibility',
    context:
      'Facilities may measure consumption at limited points while leaks, abnormal usage, tank overflow and inefficient distribution remain undetected. Facility teams may lack timely visibility and actionable alerts.',
    challenge:
      'Design a solution to detect abnormal water use, leakage or overflow and improve water-use visibility. Use flow/level sensors, simulated meter data, IoT telemetry or anomaly detection. Demonstrate alerts, possible cause investigation and conservation decision support.',
    demo: 'Sensing setup or simulated system, dashboard and anomaly/alert demonstration; scenarios and alert logic.',
    mix: 'Smart Infrastructure: Civil + ECE + CSE/AI + EEE',
    is_active: true,
  },
  {
    id: 3,
    domain: 'Civil',
    title: 'Enhancing Construction-Site Safety and Material Traceability',
    context:
      'Construction projects may experience safety risks, material wastage, delayed reporting and difficulty maintaining traceability of material movement, site conditions and compliance activities.',
    challenge:
      'Create a site-support solution for a defined safety or material-management issue such as PPE awareness, unsafe-zone monitoring, inventory, waste segregation or material traceability. Define the workflow, users, data, action mechanism and measurable demonstration.',
    demo: 'Mobile workflow, vision demo, digital checklist, traceability system or sensor warning; scenario demonstration and human-supervision approach.',
    mix: 'Smart Infrastructure: Civil + ECE + CSE/AI + EEE',
    is_active: true,
  },
  {
    id: 4,
    domain: 'Mechanical',
    title: 'Predictive Maintenance for Critical Machines',
    context:
      'Machines may be maintained using fixed schedules or reactive repair despite variable operating conditions. Unexpected failures, vibration anomalies, overheating and lubrication issues can disrupt production.',
    challenge:
      'Develop a prototype monitoring selected machine-health indicators and identifying abnormal patterns or maintenance needs. Use vibration, temperature, current, acoustic or simulated data. Demonstrate alert logic and maintenance-oriented interpretation without claiming certainty of failure prediction.',
    demo: 'Sensor node, analytics model or dashboard; normal and abnormal scenarios, detection logic and limitations.',
    mix: 'Smart Manufacturing: Mechanical + ECE + EEE + CSE/AI',
    is_active: true,
  },
  {
    id: 5,
    domain: 'Mechanical',
    title: 'Reducing Setup Time and Process Variability',
    context:
      'Manufacturing operations may experience repeated setup adjustments, inconsistent parameters, operator-dependent procedures and avoidable changeover time.',
    challenge:
      'Design an aid to standardize or optimize a defined setup, changeover or process-control task. Options include digital instructions, sensor-assisted setup, parameter recommendation, augmented guidance, fixture concepts or checklists. Demonstrate reduced ambiguity and decision support.',
    demo: 'Workflow demonstrator, fixture/mock-up, digital guide or dashboard; comparative task demonstration or simulated improvement.',
    mix: 'Smart Manufacturing: Mechanical + ECE + EEE + CSE/AI',
    is_active: true,
  },
  {
    id: 6,
    domain: 'Mechanical',
    title: 'Improving Material Handling and Ergonomics',
    context:
      'Material movement and repetitive handling can cause bottlenecks, ergonomic strain, damage or inefficient use of space and equipment.',
    challenge:
      'Create a low-cost concept to improve material movement, handling safety or ergonomics for a specific task. Consider a mechanical aid, trolley/fixture redesign, layout visualization, sensor warning or assisted workflow. Define task, load assumptions and safety boundaries.',
    demo: 'Physical mock-up, CAD/simulation, ergonomic tool or sensor demonstrator; task comparison and design rationale.',
    mix: 'Smart Manufacturing: Mechanical + ECE + EEE + CSE/AI',
    is_active: true,
  },
  {
    id: 7,
    domain: 'ECE',
    title: 'Reliable Industrial IoT Monitoring in Connectivity-Constrained Environments',
    context:
      'Industrial assets may be monitored through disconnected or incompatible systems. Connectivity interruptions, noisy data and limited edge-processing capability can reduce monitoring and alert reliability.',
    challenge:
      'Build an edge-monitoring demonstrator for a selected industrial parameter. Collect data, handle missing/noisy signals, generate local alerts and demonstrate recovery or buffering during connectivity loss.',
    demo: 'Sensor/edge device, communication demo and dashboard; test cases for noise, data loss, latency or offline operation.',
    mix: 'Smart Manufacturing / Infrastructure: ECE + Mechanical + EEE + CSE/AI',
    is_active: true,
  },
  {
    id: 8,
    domain: 'ECE',
    title: 'Machine Vision for Quality Inspection',
    context:
      'Manual visual inspection may be repetitive, inconsistent and difficult to scale for small defects, orientation, surface appearance or assembly verification.',
    challenge:
      'Develop a vision prototype for one defined inspection task using representative images or a controlled mock-up. Identify the condition, explain decision criteria and support inspector review. Address image quality, variation and human confirmation.',
    demo: 'Vision model or inspection app; sample tests, results, error cases and human-in-the-loop workflow.',
    mix: 'Smart Manufacturing: ECE + Mechanical + CSE/AI',
    is_active: true,
  },
  {
    id: 9,
    domain: 'ECE',
    title: 'Improving Sensor Reliability and Calibration Awareness',
    context:
      'Sensor readings may drift or become inconsistent due to environmental conditions, while users may lack indicators that readings should be questioned or recalibrated.',
    challenge:
      'Design a sensor-health solution to detect drift, inconsistent readings, missing data or abnormal behaviour using test or simulated data. Distinguish sensor-health alerts from process alerts.',
    demo: 'Sensor comparison rig or dashboard; test scenarios, thresholds, traceability and limitations.',
    mix: 'Smart Manufacturing: ECE + EEE + CSE/AI',
    is_active: true,
  },
  {
    id: 10,
    domain: 'EEE',
    title: 'Energy Visibility and Actionable Consumption Insights',
    context:
      'Facilities may lack equipment- or area-level visibility into consumption, peak demand, idle loads and abnormal energy use.',
    challenge:
      'Monitor or analyse energy usage and identify one actionable opportunity such as idle-load detection, peak-demand awareness, load balancing or equipment-level patterns. Demonstrate an alert or recommendation with transparent rationale.',
    demo: 'Meter/sensor system, analytics dashboard or simulation; scenarios and recommendation logic.',
    mix: 'Mobility & Electrification / Smart Infrastructure: EEE + ECE + CSE/AI',
    is_active: true,
  },
  {
    id: 11,
    domain: 'EEE',
    title: 'Battery Health and Safe Charging Awareness',
    context:
      'Battery systems may lack visibility into state-of-health indicators, temperature, charge behaviour or warning conditions, especially when information is fragmented.',
    challenge:
      'Create a safe battery-monitoring demonstrator for a defined aspect such as temperature, abnormal charging behaviour, trend visualization or health-indicator estimation using safe test data. Avoid hazardous cell manipulation.',
    demo: 'Dashboard, sensor/model using safe data; test cases, thresholds, assumptions and safety boundaries.',
    mix: 'Mobility & Electrification: EEE + Mechanical + ECE + CSE/AI',
    is_active: true,
  },
  {
    id: 12,
    domain: 'EEE',
    title: 'Improving Reliability of Distributed Renewable-Energy Systems',
    context:
      'Solar, storage or hybrid systems may experience performance variability, faults, inefficient energy use or limited visibility across operating conditions.',
    challenge:
      'Build a monitoring, diagnostic or optimization demonstrator for a renewable system or simulated microgrid. Identify underperformance, load mismatch, abnormal output or load-prioritization conditions.',
    demo: 'Simulation, dashboard or low-voltage demonstrator; scenarios and constraints.',
    mix: 'Mobility & Electrification: EEE + ECE + CSE/AI',
    is_active: true,
  },
  {
    id: 13,
    domain: 'Biomedical',
    title: 'Improving Biomedical Equipment Readiness and Maintenance Visibility',
    context:
      'Clinical and laboratory equipment may be tracked through paper records or fragmented logs, making readiness, servicing and maintenance status difficult to determine.',
    challenge:
      'Develop a non-clinical equipment-management tool for identification, readiness checklists, maintenance history, calibration reminders, issue reporting or service prioritization. Demonstrate a traceable workflow without making clinical decisions or bypassing safety.',
    demo: 'Equipment app, dashboard, QR/NFC mock-up or workflow; simulated records and issue-to-resolution path.',
    mix: 'Healthcare & Assistive Innovation: Biomedical + ECE + CSE/AI + Mechanical',
    is_active: true,
  },
  {
    id: 14,
    domain: 'Biomedical',
    title: 'Assistive Technology for Mobility, Communication or Daily Activities',
    context:
      'People with disabilities or temporary functional limitations may face barriers accessing environments, communicating needs, navigating spaces or performing daily tasks.',
    challenge:
      'Design an assistive solution for a clearly identified user and task, using accessibility principles and feedback where available. Consider adaptive device, sensor interface, communication aid or accessible digital workflow; demonstrate safety and interaction.',
    demo: 'Device mock-up, interface, sensor demo or simulation; user scenario and accessibility rationale.',
    mix: 'Healthcare & Assistive Innovation: Biomedical + ECE + CSE/AI + Mechanical',
    is_active: true,
  },
  {
    id: 15,
    domain: 'Biomedical',
    title: 'Improving Patient-Flow or Care-Workflow Visibility',
    context:
      'Healthcare facilities may experience delays, fragmented updates or manual coordination across non-clinical care workflows.',
    challenge:
      'Create a workflow-support prototype for appointment flow, equipment availability, sample tracking, queue visibility or handoff status. Use synthetic/de-identified data and avoid clinical diagnosis or treatment advice.',
    demo: 'Dashboard, mobile workflow or resource tracking; workflow simulation and privacy design.',
    mix: 'Healthcare & Assistive Innovation: Biomedical + CSE/AI + ECE',
    is_active: true,
  },
  {
    id: 16,
    domain: 'Biotechnology',
    title: 'Monitoring and Optimizing a Bioprocess or Laboratory Workflow',
    context:
      'Bioprocess and laboratory operations may involve changing conditions, manual data collection, inconsistent documentation or limited visibility into trends and quality indicators.',
    challenge:
      'Develop a safe demonstrator or analytical workflow improving monitoring, data capture, visualization or optimization for a defined process. Use simulated, published or safe classroom data unless approved resources are provided.',
    demo: 'Analytics tool, process dashboard, sensor demonstrator or simulation; variables and assumptions.',
    mix: 'Environmental & Circular Systems: Biotechnology + ECE + CSE/AI',
    is_active: true,
  },
  {
    id: 17,
    domain: 'Biotechnology',
    title: 'Rapid Screening Concept for Environmental or Industrial Bio-Indicators',
    context:
      'Environmental, industrial or agricultural settings may require timely awareness of water, soil, waste or process conditions, while testing may be periodic or resource-intensive.',
    challenge:
      'Design a screening or decision-support concept for a defined indicator, focusing on sample workflow, sensing, data interpretation, alerting or visualization. Use safe materials and validated/simulated datasets; avoid claims of regulatory-grade performance.',
    demo: 'Sensing concept, data model or dashboard; test scenarios, validation needs and safety protocol.',
    mix: 'Environmental & Circular Systems: Biotechnology + Civil + EEE + CSE/AI',
    is_active: true,
  },
  {
    id: 18,
    domain: 'Biotechnology',
    title: 'Valorization of Organic or Industrial Bio-Waste',
    context:
      'Waste streams may contain recoverable material or energy potential, but segregation, characterization, traceability and process planning can be challenging.',
    challenge:
      'Develop a concept to improve waste characterization, segregation, traceability or valorization planning for a defined stream. Consider feedstock variability, resource requirements, environmental trade-offs and end-use feasibility.',
    demo: 'Waste-flow model, decision dashboard, process mock-up or simulation; assumptions and feasibility discussion.',
    mix: 'Environmental & Circular Systems: Biotechnology + Civil + EEE + CSE/AI',
    is_active: true,
  },
  {
    id: 19,
    domain: 'CSE / IT / AI / DS',
    title: 'AI-Assisted Industrial Knowledge and Troubleshooting',
    context:
      'Operators may need to search fragmented manuals, SOPs, maintenance histories and troubleshooting records. Knowledge is difficult to access quickly and inconsistently interpreted.',
    challenge:
      'Build a retrieval-based or structured knowledge-support prototype for a defined equipment/process scenario using an approved, synthetic or public corpus. Show sources, uncertainty, access controls and escalation; avoid fabricated instructions.',
    demo: 'RAG/search assistant or document-intelligence workflow; query tests, source traceability and safeguards.',
    mix: 'Suggested stack: Python, RAG, LLM, Vector Database (non-compulsory)',
    is_active: true,
  },
  {
    id: 20,
    domain: 'CSE / IT / AI / DS',
    title: 'Cybersecurity and Access Awareness for Industrial or Campus Systems',
    context:
      'Connected systems may have unclear asset visibility, inconsistent access practices, limited cyber-hygiene awareness or difficulty prioritizing basic security actions.',
    challenge:
      'Develop a defensive, non-intrusive tool for inventory, secure configuration checklists, access review, awareness, log visualization or risk prioritization. Use synthetic environments; do not test real systems without authorization.',
    demo: 'Dashboard, checklist workflow or simulated log analytics; safe demonstration and recommendations.',
    mix: 'Suggested stack: Python, SQL, Log Analytics (non-compulsory)',
    is_active: true,
  },
  {
    id: 21,
    domain: 'CSE / IT / AI / DS',
    title: 'Data-Driven Quality, Workflow or Demand Forecasting',
    context:
      'Organizations may have operational data but limited ability to turn it into reliable forecasts, quality insights or decision-support information.',
    challenge:
      'Create an analytics or ML prototype for a defined use case using provided, synthetic or public data. Define target, data quality, evaluation and generalization limits, and present stakeholder-friendly insights.',
    demo: 'Model/dashboard/app; baseline comparison, evaluation, visualization and explainability.',
    mix: 'Suggested stack: Pandas, NumPy, Scikit-learn, Plotly, Streamlit (non-compulsory)',
    is_active: true,
  },
  {
    id: 22,
    domain: 'CSE / IT / AI / DS',
    title: 'Digital Workflow Automation and Interoperability',
    context:
      'Repeated tasks may involve manual data entry, approvals, documents and disconnected systems, causing delays and errors.',
    challenge:
      'Design a workflow automation prototype showing inputs, rules, exception handling, audit trail and approvals. Integrations may be simulated; retain human review for consequential decisions and protect data.',
    demo: 'Workflow app or automation demo; end-to-end and exception scenarios.',
    mix: 'Suggested stack: Java, Spring Boot, MySQL, HTML/CSS/JS (non-compulsory)',
    is_active: true,
  },
];

export const EVAL_CRITERIA: EvalCriterion[] = [
  {
    id: 'feasibility',
    name: 'Technical feasibility',
    weight: 20,
    color: '#2F6FE0',
    focus: 'Appropriate engineering choices and feasibility',
    top: true,
  },
  {
    id: 'prototype',
    name: 'Prototype functionality',
    weight: 20,
    color: '#5293EC',
    focus: 'Demonstration, integration and testing',
    top: true,
  },
  {
    id: 'understanding',
    name: 'Problem understanding',
    weight: 15,
    color: '#6366F1',
    focus: 'Context, users and root cause',
    top: false,
  },
  {
    id: 'innovation',
    name: 'Innovation and originality',
    weight: 15,
    color: '#14B8A6',
    focus: 'Novelty, creativity and differentiation',
    top: false,
  },
  {
    id: 'impact',
    name: 'Impact and scalability',
    weight: 10,
    color: '#22C55E',
    focus: 'Potential value and future scalability',
    top: false,
  },
  {
    id: 'interdisciplinary',
    name: 'Interdisciplinary integration',
    weight: 10,
    color: '#F59E0B',
    focus: 'Meaningful cross-disciplinary contribution',
    top: false,
  },
  {
    id: 'skills',
    name: 'Skills and execution',
    weight: 5,
    color: '#F97316',
    focus: 'Collaboration, experimentation and adaptability',
    top: false,
  },
  {
    id: 'communication',
    name: 'Communication and presentation',
    weight: 5,
    color: '#EC4899',
    focus: 'Clarity, evidence and jury interaction',
    top: false,
  },
];

export const FLIGHT_PLAN_STEPS = [
  {
    step: 1,
    title: 'Form a team of 4–6 members',
    description: 'Cross-departmental teams encouraged for complementary engineering skills.',
    positionClass: 'pos-step-1 is-valley',
  },
  {
    step: 2,
    title: 'Select an industry problem statement',
    description: 'Choose from 22 proposed challenges across 7 engineering domains.',
    positionClass: 'pos-step-2 is-peak',
  },
  {
    step: 3,
    title: 'Understand the problem & constraints',
    description: 'Analyze operational environments, edge cases, and feasibility limits early.',
    positionClass: 'pos-step-3 is-valley',
  },
  {
    step: 4,
    title: 'Design a technical solution',
    description: 'Architect the data flow, hardware/software stack, and system interfaces.',
    positionClass: 'pos-step-4 is-peak',
  },
  {
    step: 5,
    title: 'Develop a working prototype',
    description: 'Build a functioning application, simulation, or working model in 24 hours.',
    positionClass: 'pos-step-5 is-valley',
  },
  {
    step: 6,
    title: 'Test & validate your solution',
    description: 'Verify accuracy, reliability, and record clear testing results.',
    positionClass: 'pos-step-6 is-peak',
  },
  {
    step: 7,
    title: 'Present your project to the judges',
    description: 'Demo your live prototype & architecture to industry experts and faculty.',
    positionClass: 'pos-step-7 is-valley is-final',
  },
] as const;

export const SCHEDULE_SLOTS = [
  { time: '08:00–09:00', activity: 'Registration, check-in and workspace allocation' },
  { time: '09:00–09:45', activity: 'Opening, briefing and expectations' },
  { time: '09:45–11:00', activity: 'Industry challenges and Q&A' },
  { time: '11:00–12:00', activity: 'Team alignment and problem clarification' },
  { time: '12:00–13:00', activity: 'Solution architecture and prototype plan' },
  { time: '13:00–14:00', activity: 'Lunch and mentor interactions' },
  { time: '14:00–18:00', activity: 'Build sprint – Phase I' },
  { time: '18:00–18:30', activity: 'Mentor checkpoint' },
  { time: '18:30–20:00', activity: 'Build sprint – Phase II' },
  { time: '20:00–21:00', activity: 'Dinner' },
  { time: '21:00–00:00', activity: 'Build sprint – Phase III' },
  { time: '00:00–00:30', activity: 'Mentor checkpoint and progress review' },
  { time: '00:30–06:00', activity: 'Build sprint – Phase IV' },
  { time: '06:00–07:00', activity: 'Breakfast and final refinement' },
  { time: '07:00–08:30', activity: 'Prototype validation and submission' },
  { time: '08:30–11:30', activity: 'Final demos and jury evaluation' },
  { time: '11:30–12:00', activity: 'Jury deliberation, closing and recognition' },
] as const;

export const DEFAULT_RESOURCES: OfficialResource[] = [
  {
    id: 'guidelines-pdf',
    resource_key: 'guidelines_pdf',
    format_label: 'DOCX',
    title: 'Idea Submission Template & Reference Format',
    description: 'Official editable template for problem framing, architecture, testing evidence & AI disclosures.',
    storage_path: null,
    public_url:
      (import.meta.env?.VITE_GUIDELINES_PDF_URL as string) ||
      '/resources/Industrython_2027_Idea_Submission_Template.docx',
    filename: 'Industrython_2027_Idea_Submission_Template.docx',
    is_active: true,
    updated_at: '',
  },
  {
    id: 'template-pptx',
    resource_key: 'template_pptx',
    format_label: 'PPT / PPTX',
    title: 'Editable Presentation Template',
    description: 'Jury-ready slide deck layout for your 24-hour prototype pitch and demo walkthrough.',
    storage_path: null,
    public_url: (import.meta.env?.VITE_TEMPLATE_PPTX_URL as string) || '/resources/PPT.pptx',
    filename: 'MEPCO-INDUSTRYTHON-2027-Presentation-Template.pptx',
    is_active: true,
    updated_at: '',
  },
];
