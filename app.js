(() => {
  "use strict";

  // ---------------------------------------------------------
  // 1. Progressive Enhancement Fallbacks (Dialog closedby & Invoker commands)
  // ---------------------------------------------------------
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    const isOutside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
      let pressedOutside = false;
      dialog.addEventListener("pointerdown", (e) => {
        pressedOutside = isOutside(e, dialog);
      });
      dialog.addEventListener("pointerup", (e) => {
        if (pressedOutside && isOutside(e, dialog)) dialog.close();
      });
    });
  }

  if (!("commandForElement" in HTMLButtonElement.prototype)) {
    document.querySelectorAll("[data-open-dialog]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = document.getElementById(btn.dataset.openDialog);
        if (target && typeof target.showModal === "function" && !target.open) {
          target.showModal();
        }
      });
    });
  }

  // ---------------------------------------------------------
  // 2. Responsive Pill Navbar + Scroll-Spy Active Indicator
  // ---------------------------------------------------------
  const header = document.getElementById("site-header");
  const headerInner = header?.querySelector(".header-inner");
  const siteMenu = document.getElementById("site-menu");
  const navLinks = Array.from(document.querySelectorAll(".nav-pill-link"));

  if (header && headerInner && siteMenu) {
    let lastWidth = header.clientWidth;
    const isPopoverOpen = (el) => {
      try {
        return el.matches(":popover-open");
      } catch {
        return false;
      }
    };

    const syncNavbarLayout = () => {
      const wasWide = header.classList.contains("is-wide");
      const wasPopoverOpen = !wasWide && isPopoverOpen(siteMenu);

      header.classList.add("is-wide");
      siteMenu.removeAttribute("popover");
      const fitsInline = headerInner.scrollWidth <= headerInner.clientWidth + 2;

      if (fitsInline) {
        header.classList.add("is-wide");
        siteMenu.removeAttribute("popover");
      } else {
        header.classList.remove("is-wide");
        siteMenu.setAttribute("popover", "auto");
        if (wasPopoverOpen && typeof siteMenu.showPopover === "function") {
          try {
            siteMenu.showPopover();
          } catch {
            // Ignore if already open or unsupported
          }
        }
      }
    };

    syncNavbarLayout();

    const ro = new ResizeObserver(() => {
      const currentWidth = header.clientWidth;
      if (header.classList.contains("is-wide") || currentWidth > lastWidth) {
        syncNavbarLayout();
      }
      lastWidth = currentWidth;
    });
    ro.observe(header);

    // Close mobile popover when clicking a section link
    navLinks.forEach((link) => {
      link.addEventListener("click", () => {
        if (!header.classList.contains("is-wide") && isPopoverOpen(siteMenu)) {
          siteMenu.hidePopover?.();
        }
      });
    });
  }

  // Scroll-spy for floating nav pills
  const trackedSections = navLinks
    .map((link) => ({
      link,
      section: document.querySelector(link.getAttribute("href")),
    }))
    .filter((entry) => entry.section);

  const setActiveNav = (activeLink) => {
    navLinks.forEach((link) => {
      const isActive = link === activeLink;
      link.classList.toggle("is-active", isActive);
      if (isActive) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  };

  if ("IntersectionObserver" in window && trackedSections.length) {
    const navObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length) {
          const match = trackedSections.find((item) => item.section === visible[0].target);
          if (match) setActiveNav(match.link);
        }
      },
      { rootMargin: "-25% 0px -55% 0px", threshold: [0.1, 0.35, 0.6] }
    );
    trackedSections.forEach(({ section }) => navObserver.observe(section));
  }

  // ---------------------------------------------------------
  // 3. Full 22-Problem-Statement Catalogue Explorer
  // ---------------------------------------------------------
  const ALL_PROBLEMS = [
    // Civil Engineering (3)
    {
      id: 1,
      domain: "Civil",
      page: "Page 4",
      title: "Improving Early Detection of Infrastructure Deterioration",
      context: "Infrastructure owners often rely on periodic inspections, manual observations and fragmented records to identify deterioration in buildings, bridges, roads and industrial structures. Small defects such as cracks, corrosion, water ingress or deformation may be missed, inconsistently documented or identified only after they become costly to repair.",
      challenge: "Develop a practical inspection-assistance solution that captures, classifies, maps and prioritizes visible defects or deterioration indicators. It may combine mobile imaging, sensors, computer vision, structured forms, GIS or a digital model. Demonstrate defect documentation, severity categorization, and location tagging and maintenance-priority recommendations. Explain limitations and expert-verification needs.",
      demo: "Inspection app, defect-detection model, sensor demonstrator or mapped dashboard; sample defect records, classification logic and prioritization rationale.",
      mix: "Smart Infrastructure: Civil + ECE + CSE/AI + EEE"
    },
    {
      id: 2,
      domain: "Civil",
      page: "Pages 4–5",
      title: "Reducing Water Loss and Improving Water-Use Visibility",
      context: "Facilities may measure consumption at limited points while leaks, abnormal usage, tank overflow and inefficient distribution remain undetected. Facility teams may lack timely visibility and actionable alerts.",
      challenge: "Design a solution to detect abnormal water use, leakage or overflow and improve water-use visibility. Use flow/level sensors, simulated meter data, IoT telemetry or anomaly detection. Demonstrate alerts, possible cause investigation and conservation decision support.",
      demo: "Sensing setup or simulated system, dashboard and anomaly/alert demonstration; scenarios and alert logic.",
      mix: "Smart Infrastructure: Civil + ECE + CSE/AI + EEE"
    },
    {
      id: 3,
      domain: "Civil",
      page: "Page 5",
      title: "Enhancing Construction-Site Safety and Material Traceability",
      context: "Construction projects may experience safety risks, material wastage, delayed reporting and difficulty maintaining traceability of material movement, site conditions and compliance activities.",
      challenge: "Create a site-support solution for a defined safety or material-management issue such as PPE awareness, unsafe-zone monitoring, inventory, waste segregation or material traceability. Define the workflow, users, data, action mechanism and measurable demonstration.",
      demo: "Mobile workflow, vision demo, digital checklist, traceability system or sensor warning; scenario demonstration and human-supervision approach.",
      mix: "Smart Infrastructure: Civil + ECE + CSE/AI + EEE"
    },
    // Mechanical Engineering (3)
    {
      id: 4,
      domain: "Mechanical",
      page: "Pages 5–6 & 22",
      title: "Predictive Maintenance for Critical Machines",
      context: "Machines may be maintained using fixed schedules or reactive repair despite variable operating conditions. Unexpected failures, vibration anomalies, overheating and lubrication issues can disrupt production.",
      challenge: "Develop a prototype monitoring selected machine-health indicators and identifying abnormal patterns or maintenance needs. Use vibration, temperature, current, acoustic or simulated data. Demonstrate alert logic and maintenance-oriented interpretation without claiming certainty of failure prediction.",
      demo: "Sensor node, analytics model or dashboard; normal and abnormal scenarios, detection logic and limitations.",
      mix: "Smart Manufacturing: Mechanical + ECE + EEE + CSE/AI"
    },
    {
      id: 5,
      domain: "Mechanical",
      page: "Page 6",
      title: "Reducing Setup Time and Process Variability",
      context: "Manufacturing operations may experience repeated setup adjustments, inconsistent parameters, operator-dependent procedures and avoidable changeover time.",
      challenge: "Design an aid to standardize or optimize a defined setup, changeover or process-control task. Options include digital instructions, sensor-assisted setup, parameter recommendation, augmented guidance, fixture concepts or checklists. Demonstrate reduced ambiguity and decision support.",
      demo: "Workflow demonstrator, fixture/mock-up, digital guide or dashboard; comparative task demonstration or simulated improvement.",
      mix: "Smart Manufacturing: Mechanical + ECE + EEE + CSE/AI"
    },
    {
      id: 6,
      domain: "Mechanical",
      page: "Pages 6–7",
      title: "Improving Material Handling and Ergonomics",
      context: "Material movement and repetitive handling can cause bottlenecks, ergonomic strain, damage or inefficient use of space and equipment.",
      challenge: "Create a low-cost concept to improve material movement, handling safety or ergonomics for a specific task. Consider a mechanical aid, trolley/fixture redesign, layout visualization, sensor warning or assisted workflow. Define task, load assumptions and safety boundaries.",
      demo: "Physical mock-up, CAD/simulation, ergonomic tool or sensor demonstrator; task comparison and design rationale.",
      mix: "Smart Manufacturing: Mechanical + ECE + EEE + CSE/AI"
    },
    // ECE (3)
    {
      id: 7,
      domain: "ECE",
      page: "Page 7",
      title: "Reliable Industrial IoT Monitoring in Connectivity-Constrained Environments",
      context: "Industrial assets may be monitored through disconnected or incompatible systems. Connectivity interruptions, noisy data and limited edge-processing capability can reduce monitoring and alert reliability.",
      challenge: "Build an edge-monitoring demonstrator for a selected industrial parameter. Collect data, handle missing/noisy signals, generate local alerts and demonstrate recovery or buffering during connectivity loss.",
      demo: "Sensor/edge device, communication demo and dashboard; test cases for noise, data loss, latency or offline operation.",
      mix: "Smart Manufacturing / Infrastructure: ECE + Mechanical + EEE + CSE/AI"
    },
    {
      id: 8,
      domain: "ECE",
      page: "Page 7",
      title: "Machine Vision for Quality Inspection",
      context: "Manual visual inspection may be repetitive, inconsistent and difficult to scale for small defects, orientation, surface appearance or assembly verification.",
      challenge: "Develop a vision prototype for one defined inspection task using representative images or a controlled mock-up. Identify the condition, explain decision criteria and support inspector review. Address image quality, variation and human confirmation.",
      demo: "Vision model or inspection app; sample tests, results, error cases and human-in-the-loop workflow.",
      mix: "Smart Manufacturing: ECE + Mechanical + CSE/AI"
    },
    {
      id: 9,
      domain: "ECE",
      page: "Page 8",
      title: "Improving Sensor Reliability and Calibration Awareness",
      context: "Sensor readings may drift or become inconsistent due to environmental conditions, while users may lack indicators that readings should be questioned or recalibrated.",
      challenge: "Design a sensor-health solution to detect drift, inconsistent readings, missing data or abnormal behaviour using test or simulated data. Distinguish sensor-health alerts from process alerts.",
      demo: "Sensor comparison rig or dashboard; test scenarios, thresholds, traceability and limitations.",
      mix: "Smart Manufacturing: ECE + EEE + CSE/AI"
    },
    // EEE (3)
    {
      id: 10,
      domain: "EEE",
      page: "Page 8",
      title: "Energy Visibility and Actionable Consumption Insights",
      context: "Facilities may lack equipment- or area-level visibility into consumption, peak demand, idle loads and abnormal energy use.",
      challenge: "Monitor or analyse energy usage and identify one actionable opportunity such as idle-load detection, peak-demand awareness, load balancing or equipment-level patterns. Demonstrate an alert or recommendation with transparent rationale.",
      demo: "Meter/sensor system, analytics dashboard or simulation; scenarios and recommendation logic.",
      mix: "Mobility & Electrification / Smart Infrastructure: EEE + ECE + CSE/AI"
    },
    {
      id: 11,
      domain: "EEE",
      page: "Pages 8–9",
      title: "Battery Health and Safe Charging Awareness",
      context: "Battery systems may lack visibility into state-of-health indicators, temperature, charge behaviour or warning conditions, especially when information is fragmented.",
      challenge: "Create a safe battery-monitoring demonstrator for a defined aspect such as temperature, abnormal charging behaviour, trend visualization or health-indicator estimation using safe test data. Avoid hazardous cell manipulation.",
      demo: "Dashboard, sensor/model using safe data; test cases, thresholds, assumptions and safety boundaries.",
      mix: "Mobility & Electrification: EEE + Mechanical + ECE + CSE/AI"
    },
    {
      id: 12,
      domain: "EEE",
      page: "Page 9",
      title: "Improving Reliability of Distributed Renewable-Energy Systems",
      context: "Solar, storage or hybrid systems may experience performance variability, faults, inefficient energy use or limited visibility across operating conditions.",
      challenge: "Build a monitoring, diagnostic or optimization demonstrator for a renewable system or simulated microgrid. Identify underperformance, load mismatch, abnormal output or load-prioritization conditions.",
      demo: "Simulation, dashboard or low-voltage demonstrator; scenarios and constraints.",
      mix: "Mobility & Electrification: EEE + ECE + CSE/AI"
    },
    // Biomedical Engineering (3)
    {
      id: 13,
      domain: "Biomedical",
      page: "Pages 9–10",
      title: "Improving Biomedical Equipment Readiness and Maintenance Visibility",
      context: "Clinical and laboratory equipment may be tracked through paper records or fragmented logs, making readiness, servicing and maintenance status difficult to determine.",
      challenge: "Develop a non-clinical equipment-management tool for identification, readiness checklists, maintenance history, calibration reminders, issue reporting or service prioritization. Demonstrate a traceable workflow without making clinical decisions or bypassing safety.",
      demo: "Equipment app, dashboard, QR/NFC mock-up or workflow; simulated records and issue-to-resolution path.",
      mix: "Healthcare & Assistive Innovation: Biomedical + ECE + CSE/AI + Mechanical"
    },
    {
      id: 14,
      domain: "Biomedical",
      page: "Page 10",
      title: "Assistive Technology for Mobility, Communication or Daily Activities",
      context: "People with disabilities or temporary functional limitations may face barriers accessing environments, communicating needs, navigating spaces or performing daily tasks.",
      challenge: "Design an assistive solution for a clearly identified user and task, using accessibility principles and feedback where available. Consider adaptive device, sensor interface, communication aid or accessible digital workflow; demonstrate safety and interaction.",
      demo: "Device mock-up, interface, sensor demo or simulation; user scenario and accessibility rationale.",
      mix: "Healthcare & Assistive Innovation: Biomedical + ECE + CSE/AI + Mechanical"
    },
    {
      id: 15,
      domain: "Biomedical",
      page: "Page 10",
      title: "Improving Patient-Flow or Care-Workflow Visibility",
      context: "Healthcare facilities may experience delays, fragmented updates or manual coordination across non-clinical care workflows.",
      challenge: "Create a workflow-support prototype for appointment flow, equipment availability, sample tracking, queue visibility or handoff status. Use synthetic/de-identified data and avoid clinical diagnosis or treatment advice.",
      demo: "Dashboard, mobile workflow or resource tracking; workflow simulation and privacy design.",
      mix: "Healthcare & Assistive Innovation: Biomedical + CSE/AI + ECE"
    },
    // Biotechnology (3)
    {
      id: 16,
      domain: "Biotechnology",
      page: "Page 11",
      title: "Monitoring and Optimizing a Bioprocess or Laboratory Workflow",
      context: "Bioprocess and laboratory operations may involve changing conditions, manual data collection, inconsistent documentation or limited visibility into trends and quality indicators.",
      challenge: "Develop a safe demonstrator or analytical workflow improving monitoring, data capture, visualization or optimization for a defined process. Use simulated, published or safe classroom data unless approved resources are provided.",
      demo: "Analytics tool, process dashboard, sensor demonstrator or simulation; variables and assumptions.",
      mix: "Environmental & Circular Systems: Biotechnology + ECE + CSE/AI"
    },
    {
      id: 17,
      domain: "Biotechnology",
      page: "Page 11",
      title: "Rapid Screening Concept for Environmental or Industrial Bio-Indicators",
      context: "Environmental, industrial or agricultural settings may require timely awareness of water, soil, waste or process conditions, while testing may be periodic or resource-intensive.",
      challenge: "Design a screening or decision-support concept for a defined indicator, focusing on sample workflow, sensing, data interpretation, alerting or visualization. Use safe materials and validated/simulated datasets; avoid claims of regulatory-grade performance.",
      demo: "Sensing concept, data model or dashboard; test scenarios, validation needs and safety protocol.",
      mix: "Environmental & Circular Systems: Biotechnology + Civil + EEE + CSE/AI"
    },
    {
      id: 18,
      domain: "Biotechnology",
      page: "Pages 11–12",
      title: "Valorization of Organic or Industrial Bio-Waste",
      context: "Waste streams may contain recoverable material or energy potential, but segregation, characterization, traceability and process planning can be challenging.",
      challenge: "Develop a concept to improve waste characterization, segregation, traceability or valorization planning for a defined stream. Consider feedstock variability, resource requirements, environmental trade-offs and end-use feasibility.",
      demo: "Waste-flow model, decision dashboard, process mock-up or simulation; assumptions and feasibility discussion.",
      mix: "Environmental & Circular Systems: Biotechnology + Civil + EEE + CSE/AI"
    },
    // Computer Science, IT, AI, Data Science (4)
    {
      id: 19,
      domain: "CSE / IT / AI / DS",
      page: "Page 12",
      title: "AI-Assisted Industrial Knowledge and Troubleshooting",
      context: "Operators may need to search fragmented manuals, SOPs, maintenance histories and troubleshooting records. Knowledge is difficult to access quickly and inconsistently interpreted.",
      challenge: "Build a retrieval-based or structured knowledge-support prototype for a defined equipment/process scenario using an approved, synthetic or public corpus. Show sources, uncertainty, access controls and escalation; avoid fabricated instructions.",
      demo: "RAG/search assistant or document-intelligence workflow; query tests, source traceability and safeguards.",
      mix: "Suggested stack: Python, RAG, LLM, Vector Database (non-compulsory)"
    },
    {
      id: 20,
      domain: "CSE / IT / AI / DS",
      page: "Pages 12–13",
      title: "Cybersecurity and Access Awareness for Industrial or Campus Systems",
      context: "Connected systems may have unclear asset visibility, inconsistent access practices, limited cyber-hygiene awareness or difficulty prioritizing basic security actions.",
      challenge: "Develop a defensive, non-intrusive tool for inventory, secure configuration checklists, access review, awareness, log visualization or risk prioritization. Use synthetic environments; do not test real systems without authorization.",
      demo: "Dashboard, checklist workflow or simulated log analytics; safe demonstration and recommendations.",
      mix: "Suggested stack: Python, SQL, Log Analytics (non-compulsory)"
    },
    {
      id: 21,
      domain: "CSE / IT / AI / DS",
      page: "Page 13",
      title: "Data-Driven Quality, Workflow or Demand Forecasting",
      context: "Organizations may have operational data but limited ability to turn it into reliable forecasts, quality insights or decision-support information.",
      challenge: "Create an analytics or ML prototype for a defined use case using provided, synthetic or public data. Define target, data quality, evaluation and generalization limits, and present stakeholder-friendly insights.",
      demo: "Model/dashboard/app; baseline comparison, evaluation, visualization and explainability.",
      mix: "Suggested stack: Pandas, NumPy, Scikit-learn, Plotly, Streamlit (non-compulsory)"
    },
    {
      id: 22,
      domain: "CSE / IT / AI / DS",
      page: "Page 13",
      title: "Digital Workflow Automation and Interoperability",
      context: "Repeated tasks may involve manual data entry, approvals, documents and disconnected systems, causing delays and errors.",
      challenge: "Design a workflow automation prototype showing inputs, rules, exception handling, audit trail and approvals. Integrations may be simulated; retain human review for consequential decisions and protect data.",
      demo: "Workflow app or automation demo; end-to-end and exception scenarios.",
      mix: "Suggested stack: Java, Spring Boot, MySQL, HTML/CSS/JS (non-compulsory)"
    }
  ];

  const catalogueGrid = document.getElementById("ps-catalogue-grid");
  const catalogueCount = document.getElementById("catalogue-count");
  const catalogueEmpty = document.getElementById("catalogue-empty");
  const domainSearch = document.getElementById("domain-search");
  const domainPillBtns = Array.from(document.querySelectorAll(".domain-pill-btn[data-domain]"));

  const challengeDialog = document.getElementById("challenge-detail-dialog");
  const cDomain = document.getElementById("challenge-dialog-domain");
  const cNum = document.getElementById("challenge-dialog-num");
  const cTitle = document.getElementById("challenge-dialog-title");
  const cContext = document.getElementById("challenge-dialog-context");
  const cTask = document.getElementById("challenge-dialog-task");
  const cDemo = document.getElementById("challenge-dialog-demo");
  const cMix = document.getElementById("challenge-dialog-mix");

  const DOMAIN_THEMES = {
    "Civil": {
      theme: "civil",
      glow: "rgba(251, 191, 36, 0.14)",
      icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/></svg>'
    },
    "Mechanical": {
      theme: "mechanical",
      glow: "rgba(251, 146, 60, 0.14)",
      icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>'
    },
    "ECE": {
      theme: "ece",
      glow: "rgba(20, 184, 166, 0.13)",
      icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/></svg>'
    },
    "EEE": {
      theme: "eee",
      glow: "rgba(132, 204, 22, 0.14)",
      icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>'
    },
    "Biomedical": {
      theme: "biomedical",
      glow: "rgba(6, 182, 212, 0.14)",
      icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>'
    },
    "Biotechnology": {
      theme: "biotechnology",
      glow: "rgba(16, 185, 129, 0.14)",
      icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v7.31"/><path d="M14 9.3V2"/><path d="M8.5 2h7"/><path d="M14 9.3a6.5 6.5 0 1 1-4 0"/><path d="M5.52 16h12.96"/></svg>'
    },
    "CSE / IT / AI / DS": {
      theme: "computing",
      glow: "rgba(79, 70, 229, 0.13)",
      icon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>'
    }
  };

  const buildCardSvgPath = (w, h, nw, nh) => {
    const r = 26;
    const rt = 20;
    const re = 18;
    const rr = 22;
    const safeNw = Math.max(re + rr + 8, Math.min(nw, w - r - rt - 28));
    const xCut = w - safeNw;
    return [
      `M 0 ${r}`,
      `A ${r} ${r} 0 0 1 ${r} 0`,
      `L ${xCut - rt} 0`,
      `A ${rt} ${rt} 0 0 1 ${xCut} ${rt}`,
      `L ${xCut} ${nh - re}`,
      `A ${re} ${re} 0 0 0 ${xCut + re} ${nh}`,
      `L ${w - rr} ${nh}`,
      `A ${rr} ${rr} 0 0 1 ${w} ${nh + rr}`,
      `L ${w} ${h - r}`,
      `A ${r} ${r} 0 0 1 ${w - r} ${h}`,
      `L ${r} ${h}`,
      `A ${r} ${r} 0 0 1 0 ${h - r}`,
      "Z"
    ].join(" ");
  };

  const syncCardGeometry = (card) => {
    const w = card.clientWidth;
    const h = card.clientHeight;
    if (!w || !h) return;

    const svg = card.querySelector(".challenge-card-svg");
    const pill = card.querySelector(".challenge-cat-pill");
    const foot = card.querySelector(".challenge-card-foot");
    if (!svg || !pill || !foot) return;

    const nw = Math.ceil(pill.offsetWidth) + 14;
    const nh = 46;
    const fh = Math.ceil(foot.offsetHeight);

    card.style.setProperty("--cutout-reserve", `${nw + 8}px`);
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);

    const d = buildCardSvgPath(w, h, nw, nh);
    svg.querySelectorAll(".challenge-svg-path").forEach((el) => el.setAttribute("d", d));

    const footRect = svg.querySelector(".challenge-svg-footer-rect");
    const footLine = svg.querySelector(".challenge-svg-footer-line");
    const footY = h - fh;
    if (footRect) {
      footRect.setAttribute("y", String(footY));
      footRect.setAttribute("width", String(w));
      footRect.setAttribute("height", String(fh));
    }
    if (footLine) {
      footLine.setAttribute("x1", "0");
      footLine.setAttribute("x2", String(w));
      footLine.setAttribute("y1", String(footY));
      footLine.setAttribute("y2", String(footY));
    }
  };

  const syncAllCards = () => {
    if (!catalogueGrid) return;
    catalogueGrid.querySelectorAll(".challenge-card").forEach(syncCardGeometry);
  };

  let activeDomain = "all";

  const openChallengeModal = (problem) => {
    if (!challengeDialog) return;
    cDomain.textContent = problem.domain;
    cNum.textContent = `Challenge #${String(problem.id).padStart(2, "0")} of 22`;
    cTitle.textContent = problem.title;
    cContext.textContent = problem.context;
    cTask.textContent = problem.challenge;
    cDemo.textContent = problem.demo;
    cMix.textContent = problem.mix;
    challengeDialog.showModal();
  };

  const renderCatalogue = () => {
    if (!catalogueGrid) return;
    const q = (domainSearch?.value || "").trim().toLowerCase();

    const filtered = ALL_PROBLEMS.filter((p) => {
      const domainMatch = activeDomain === "all" || p.domain === activeDomain;
      if (!domainMatch) return false;
      if (!q) return true;
      const haystack = `${p.domain} ${p.title} ${p.context} ${p.challenge} ${p.demo} ${p.mix}`.toLowerCase();
      return haystack.includes(q);
    });

    catalogueGrid.innerHTML = "";

    filtered.forEach((p) => {
      const meta = DOMAIN_THEMES[p.domain] || DOMAIN_THEMES["CSE / IT / AI / DS"];
      const card = document.createElement("article");
      card.className = "challenge-card";
      card.dataset.theme = meta.theme;

      const numStr = String(p.id).padStart(2, "0");
      const primaryDemo = p.demo.split(";")[0].trim();
      const parts = primaryDemo.split(",").map((s) => s.trim());
      let shortDemo = parts[0];
      if (shortDemo.length < 18 && parts[1]) {
        shortDemo = `${parts[0]} / ${parts[1]}`;
      }
      if (shortDemo.length > 36) {
        shortDemo = shortDemo.split(" or ")[0].trim();
      }

      card.innerHTML = `
        <svg class="challenge-card-svg" aria-hidden="true">
          <defs>
            <linearGradient id="card-base-${p.id}" x1="0%" y1="0%" x2="85%" y2="100%">
              <stop offset="0%" stop-color="#FFFFFF"/>
              <stop offset="55%" stop-color="#FBFCFF"/>
              <stop offset="100%" stop-color="#F4F8FF"/>
            </linearGradient>
            <radialGradient id="card-glow-${p.id}" cx="14%" cy="14%" r="64%">
              <stop offset="0%" stop-color="${meta.glow}"/>
              <stop offset="100%" stop-color="rgba(255, 255, 255, 0)"/>
            </radialGradient>
            <linearGradient id="card-rim-${p.id}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="rgba(25, 55, 115, 0.13)"/>
              <stop offset="50%" stop-color="rgba(25, 55, 115, 0.08)"/>
              <stop offset="100%" stop-color="rgba(25, 55, 115, 0.12)"/>
            </linearGradient>
            <clipPath id="card-clip-${p.id}">
              <path class="challenge-svg-path"/>
            </clipPath>
          </defs>
          <path class="challenge-svg-path" fill="url(#card-base-${p.id})"/>
          <path class="challenge-svg-path challenge-svg-glow" fill="url(#card-glow-${p.id})"/>
          <g clip-path="url(#card-clip-${p.id})">
            <rect class="challenge-svg-footer-rect" x="0" y="230" width="380" height="70" fill="rgba(235, 242, 255, 0.62)"/>
            <line class="challenge-svg-footer-line" x1="0" y1="230" x2="380" y2="230" stroke="rgba(25, 55, 115, 0.08)" stroke-width="1"/>
          </g>
          <path class="challenge-svg-path" fill="none" stroke="url(#card-rim-${p.id})" stroke-width="1"/>
        </svg>

        <span class="challenge-cat-pill">
          <span class="cat-pill-emblem" aria-hidden="true">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
              <path d="M3 18h18v2H3v-2zm0-2l2-9 4.5 4L12 5l2.5 6L19 7l2 9H3z"/>
            </svg>
          </span>
          <span>${p.domain}</span>
        </span>

        <div class="challenge-card-main">
          <div class="challenge-shoulder">
            <span class="challenge-icon-box" aria-hidden="true">${meta.icon}</span>
            <div class="challenge-id-group">
              <span class="challenge-index">PS #${numStr}</span>
              <span class="challenge-verified-dot" aria-hidden="true">
                <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
              </span>
            </div>
          </div>

          <h3>${p.title}</h3>

          <p class="challenge-snippet">${p.context}</p>
        </div>

        <div class="challenge-card-foot">
          <div class="challenge-demo-summary">
            <span class="demo-label">Expected Demo</span>
            <span class="challenge-demo-value" title="${primaryDemo}">${shortDemo}</span>
          </div>
          <button type="button" class="btn-challenge-brief">Full Brief</button>
        </div>
      `;

      const briefBtn = card.querySelector(".btn-challenge-brief");
      briefBtn.addEventListener("click", () => openChallengeModal(p));

      catalogueGrid.appendChild(card);
    });

    syncAllCards();

    if (catalogueCount) {
      catalogueCount.textContent = `Showing ${filtered.length} of ${ALL_PROBLEMS.length} statements`;
    }
    if (catalogueEmpty) {
      catalogueEmpty.hidden = filtered.length > 0;
    }
  };

  if (catalogueGrid) {
    renderCatalogue();

    const gridResizeObserver = new ResizeObserver(syncAllCards);
    gridResizeObserver.observe(catalogueGrid);
    document.fonts?.ready?.then(syncAllCards);
    window.addEventListener("load", syncAllCards);

    domainPillBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        activeDomain = btn.dataset.domain || "all";
        domainPillBtns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-pressed", active ? "true" : "false");
        });
        renderCatalogue();
      });
    });

    domainSearch?.addEventListener("input", renderCatalogue);
  }

  // ---------------------------------------------------------
  // 5b. Wavy Flight Plan Node Selection
  // ---------------------------------------------------------
  const waveSteps = Array.from(document.querySelectorAll(".wave-step[data-step]"));
  const waveStatusPill = document.getElementById("wave-status-pill");

  if (waveSteps.length) {
    const activateWaveStep = (targetStep) => {
      const stepNum = targetStep.dataset.step || "1";
      const stepTitle = targetStep.querySelector("h3")?.textContent || "";

      waveSteps.forEach((step) => {
        const active = step === targetStep;
        step.classList.toggle("is-active", active);
        const btn = step.querySelector(".wave-hex-btn");
        if (btn) btn.setAttribute("aria-pressed", active ? "true" : "false");
      });

      if (waveStatusPill) {
        const tag = waveStatusPill.querySelector(".pill-step-tag");
        const name = waveStatusPill.querySelector(".pill-step-name");
        if (tag) tag.textContent = `Step 0${stepNum} / 07`;
        if (name) name.textContent = stepTitle;
      }
    };

    waveSteps.forEach((step) => {
      const btn = step.querySelector(".wave-hex-btn");
      if (!btn) return;
      btn.addEventListener("click", () => activateWaveStep(step));
      btn.addEventListener("mouseenter", () => activateWaveStep(step));
    });
  }

  // ---------------------------------------------------------
  // 6. Creative Evaluation Radial Chart ("Your Road to 100")
  // ---------------------------------------------------------
  const EVAL_CRITERIA = [
    {
      id: "feasibility",
      name: "Technical feasibility",
      weight: 20,
      color: "#2F6FE0",
      focus: "Appropriate engineering choices and feasibility",
      top: true
    },
    {
      id: "prototype",
      name: "Prototype functionality",
      weight: 20,
      color: "#5293EC",
      focus: "Demonstration, integration and testing",
      top: true
    },
    {
      id: "understanding",
      name: "Problem understanding",
      weight: 15,
      color: "#6366F1",
      focus: "Context, users and root cause",
      top: false
    },
    {
      id: "innovation",
      name: "Innovation and originality",
      weight: 15,
      color: "#14B8A6",
      focus: "Novelty, creativity and differentiation",
      top: false
    },
    {
      id: "impact",
      name: "Impact and scalability",
      weight: 10,
      color: "#22C55E",
      focus: "Potential value and future scalability",
      top: false
    },
    {
      id: "interdisciplinary",
      name: "Interdisciplinary integration",
      weight: 10,
      color: "#F59E0B",
      focus: "Meaningful cross-disciplinary contribution",
      top: false
    },
    {
      id: "skills",
      name: "Skills and execution",
      weight: 5,
      color: "#F97316",
      focus: "Collaboration, experimentation and adaptability",
      top: false
    },
    {
      id: "communication",
      name: "Communication and presentation",
      weight: 5,
      color: "#EC4899",
      focus: "Clarity, evidence and jury interaction",
      top: false
    }
  ];

  const wheelSvg = document.getElementById("score-wheel-svg");
  const wheelLegend = document.getElementById("wheel-legend");
  const wheelCenterNum = document.getElementById("wheel-center-num");
  const wheelCenterLabel = document.getElementById("wheel-center-label");
  const focusTitle = document.getElementById("focus-box-title");
  const focusTag = document.getElementById("focus-priority-tag");
  const focusDesc = document.getElementById("focus-box-desc");

  if (wheelSvg && wheelLegend) {
    const SVG_NS = "http://www.w3.org/2000/svg";
    const R = 106;
    const C = 2 * Math.PI * R;
    const GAP_ARC = 31;
    const DRAWABLE = C - EVAL_CRITERIA.length * GAP_ARC;

    let selectedId = EVAL_CRITERIA[0].id;
    const segEls = new Map();
    const btnEls = new Map();

    // Subtle track ring underneath segments
    const track = document.createElementNS(SVG_NS, "circle");
    track.setAttribute("cx", "140");
    track.setAttribute("cy", "140");
    track.setAttribute("r", String(R));
    track.setAttribute("fill", "none");
    track.setAttribute("stroke", "#EDF3FF");
    track.setAttribute("stroke-width", "24");
    wheelSvg.appendChild(track);

    let offsetCursor = 0;

    EVAL_CRITERIA.forEach((item) => {
      const arcLen = (item.weight / 100) * DRAWABLE;
      const baseStroke = item.top ? 25 : 20;

      const circle = document.createElementNS(SVG_NS, "circle");
      circle.setAttribute("cx", "140");
      circle.setAttribute("cy", "140");
      circle.setAttribute("r", String(R));
      circle.setAttribute("stroke", item.color);
      circle.setAttribute("stroke-width", String(baseStroke));
      circle.setAttribute("stroke-dasharray", `${arcLen.toFixed(2)} ${(C - arcLen).toFixed(2)}`);
      circle.setAttribute("stroke-dashoffset", `${(-offsetCursor).toFixed(2)}`);
      circle.setAttribute("transform", "rotate(-90 140 140)");
      circle.setAttribute("class", "wheel-segment");
      circle.dataset.criterion = item.id;
      circle.dataset.baseStroke = String(baseStroke);

      wheelSvg.appendChild(circle);
      segEls.set(item.id, circle);

      offsetCursor += arcLen + GAP_ARC;

      const listWrap = document.createElement("div");
      listWrap.setAttribute("role", "listitem");

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `wheel-legend-btn${item.top ? " is-top" : ""}`;
      btn.setAttribute("aria-pressed", item.id === selectedId ? "true" : "false");
      btn.innerHTML = `
        <span class="legend-left">
          <span class="legend-swatch" style="background:${item.color}" aria-hidden="true"></span>
          <span class="legend-name">${item.name}</span>
        </span>
        <span class="legend-badges">
          ${item.top ? '<span class="legend-top-star" title="Top-weighted pillar" aria-label="Top-weighted pillar">&#9733;</span>' : ""}
          <span class="legend-pct">${item.weight}%</span>
        </span>
      `;

      listWrap.appendChild(btn);
      wheelLegend.appendChild(listWrap);
      btnEls.set(item.id, btn);
    });

    const applyHighlight = (targetId, isHover = false) => {
      const item = EVAL_CRITERIA.find((c) => c.id === targetId) || EVAL_CRITERIA[0];

      segEls.forEach((seg, id) => {
        const active = id === item.id;
        const base = Number(seg.dataset.baseStroke || "20");
        seg.classList.toggle("is-highlighted", active);
        seg.classList.toggle("is-dimmed", !active);
        seg.setAttribute("stroke-width", String(active ? base + 5 : base));
      });

      btnEls.forEach((btn, id) => {
        const active = id === item.id;
        btn.classList.toggle("is-active", active);
        if (!isHover) {
          btn.setAttribute("aria-pressed", id === selectedId ? "true" : "false");
        }
      });

      if (wheelCenterNum) wheelCenterNum.textContent = `${item.weight}%`;
      if (wheelCenterLabel) wheelCenterLabel.textContent = item.name;
      if (focusTitle) focusTitle.textContent = `${item.name} • ${item.weight}%`;
      if (focusTag) {
        focusTag.textContent = item.top ? "Top Priority Weight" : "Evaluation Criterion";
      }
      if (focusDesc) focusDesc.textContent = item.focus;
    };

    const resetToTotal = () => {
      segEls.forEach((seg) => {
        seg.classList.remove("is-highlighted", "is-dimmed");
        seg.setAttribute("stroke-width", seg.dataset.baseStroke || "20");
      });
      btnEls.forEach((btn, id) => {
        btn.classList.toggle("is-active", id === selectedId);
        btn.setAttribute("aria-pressed", id === selectedId ? "true" : "false");
      });
      if (wheelCenterNum) wheelCenterNum.textContent = "100";
      if (wheelCenterLabel) wheelCenterLabel.textContent = "Total Marks";
    };

    // Initialize default focus text while keeping center hub at 100 Marks
    const defaultItem = EVAL_CRITERIA[0];
    btnEls.get(defaultItem.id)?.classList.add("is-active");
    if (focusTitle) focusTitle.textContent = `${defaultItem.name} • ${defaultItem.weight}%`;
    if (focusDesc) focusDesc.textContent = defaultItem.focus;

    EVAL_CRITERIA.forEach((item) => {
      const seg = segEls.get(item.id);
      const btn = btnEls.get(item.id);

      [seg, btn].forEach((el) => {
        if (!el) return;
        el.addEventListener("mouseenter", () => applyHighlight(item.id, true));
        el.addEventListener("click", () => {
          selectedId = item.id;
          applyHighlight(item.id, false);
        });
      });

      btn?.addEventListener("focus", () => applyHighlight(item.id, true));
      btn?.addEventListener("blur", () => {
        if (!wheelLegend.contains(document.activeElement)) {
          resetToTotal();
        }
      });
    });

    wheelSvg.addEventListener("mouseleave", resetToTotal);
    wheelLegend.addEventListener("mouseleave", resetToTotal);
  }

  // ---------------------------------------------------------
  // 7. Presentation Starter Kit Resources (Centralized Config)
  // ---------------------------------------------------------
  // Add official file paths (e.g. "assets/submission-guidelines.pdf") when ready.
  const SUBMISSION_RESOURCES = [
    {
      id: "guidelines-pdf",
      type: "pdf",
      formatLabel: "PDF",
      title: "Submission Guidelines & Reference Format",
      description: "Official structure for problem framing, architecture, testing evidence & AI disclosures.",
      url: null,
      filename: "MEPCO-INDUSTRYTHON-2027-Submission-Guidelines.pdf"
    },
    {
      id: "template-pptx",
      type: "pptx",
      formatLabel: "PPT / PPTX",
      title: "Editable Presentation Template",
      description: "Jury-ready slide deck layout for your 24-hour prototype pitch and demo walkthrough.",
      url: null,
      filename: "MEPCO-INDUSTRYTHON-2027-Presentation-Template.pptx"
    }
  ];

  const resourcesContainer = document.getElementById("starter-kit-resources");
  if (resourcesContainer) {
    const FILE_ICONS = {
      pdf: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
      pptx: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/><path d="M7 12l3-3 3 2 4-4"/></svg>'
    };

    SUBMISSION_RESOURCES.forEach((res) => {
      const row = document.createElement("div");
      row.className = "resource-row";

      const actionMarkup = res.url
        ? `<a class="resource-action-btn" href="${res.url}" download="${res.filename}">Download ${res.formatLabel.split(" ")[0]} &darr;</a>`
        : `<span class="resource-action-btn is-unavailable" aria-label="${res.title} download coming soon">Coming Soon</span>`;

      row.innerHTML = `
        <div class="resource-row-main">
          <span class="resource-file-icon ${res.type === "pdf" ? "is-pdf" : "is-pptx"}" aria-hidden="true">
            ${FILE_ICONS[res.type] || FILE_ICONS.pdf}
          </span>
          <div class="resource-meta">
            <div class="resource-title-line">
              <strong>${res.title}</strong>
              <span class="resource-ext-badge">${res.formatLabel}</span>
            </div>
            <p>${res.description}</p>
          </div>
        </div>
        ${actionMarkup}
      `;

      resourcesContainer.appendChild(row);
    });
  }

})();
