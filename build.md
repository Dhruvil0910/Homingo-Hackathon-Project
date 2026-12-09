GOAL  •  Build a working AI-powered Root Cause Analysis workflow for a pharmaceutical manufacturer producing Active Pharmaceutical Ingredients (API).

1. What You Need to Build
Research how pharmaceutical manufacturers investigate quality issues during API manufacturing. Based on your research, design and build a working AI-powered RCA module that helps quality professionals investigate incidents, analyze available evidence, identify potential root causes, and recommend corrective and preventive actions (CAPA).
Understand the End-to-End Quality Workflow
Before developing the product, research how an API pharmaceutical manufacturer handles a quality incident through the following workflow:
Deviation Identification → Root Cause Analysis (RCA) → Corrective and Preventive Actions (CAPA)
Understand how a deviation is recorded and investigated, how its root cause is identified using supporting evidence, and how appropriate corrective and preventive actions are defined and tracked.
Design your module to demonstrate how AI can assist quality professionals throughout this workflow, from deviation information intake to root cause analysis and CAPA recommendations, while allowing users to review and edit AI-generated information.
Research the workflow independently and make sensible product and design decisions. No UI template is provided.



Pharma API RCA Methodology
Active Pharmaceutical Ingredient (API) manufacturers operate under strict cGMP regulations—primarily ICH Q7 (GMP for APIs), ICH Q9 (Quality Risk Management), and ICH Q10 (Pharmaceutical Quality System). When a quality incident occurs during chemical synthesis, crystallisation, filtration, drying, or packaging, quality assurance (QA) teams follow a strict evidence-backed lifecycle:

Deviation Identification & Immediate Containment

Log core identifiers: Deviation ID, API Name, Batch/Lot Number, Manufacturing Stage, Equipment/Reactor ID, Date of Occurrence vs. Discovery, and Criticality (Minor, Major, or Critical).

Execute immediate containment (e.g., placing the affected batch under QA quarantine) before investigation begins.

Evidence Collection

Gather objective records: Batch Manufacturing Records (BMR), SCADA/PLC temperature and pressure logs, HPLC/GC analytical chromatograms, equipment calibration logs, Raw Material Certificates of Analysis (CoA), SOP revision history, and operator training records.

Structured Root Cause Analysis (RCA)

Fishbone (Ishikawa 6Ms): Categorise potential factors across Man (training, shift handover), Machine (reactor jacket leak, sensor drift, centrifuge seal), Material (solvent moisture content, starting material impurity), Method (unclear SOP step, wrong heating ramp rate), Measurement (uncalibrated pH probe, HPLC integration error), and Mother Nature / Environment (cleanroom relative humidity, HVAC pressure drop).

5 Whys: Iteratively ask "Why?" starting from the observable failure (e.g., "Residual solvent exceeded 3000 ppm limit") until reaching a systemic failure. In pharma audits, stopping at "human error" is a red flag—investigators must trace why the system allowed the error (e.g., "No PLC interlock or dual-verification step in BMR").

Root Cause vs. Contributing Factors & Evidence Verification

Separate the Probable Root Cause (eliminating it prevents recurrence) from Contributing Factors (conditions that worsened the issue).

Explicitly document Missing Evidence (e.g., "Calibration certificate for Vacuum Dryer VD-02 pressure gauge not attached").

Under ALCOA+ data integrity rules, AI outputs must remain labelled as unverified suggestions until a Qualified Person / QA Reviewer links objective evidence and signs off.

CAPA Definition & Effectiveness Verification

Correction: Immediate fix for the affected batch/equipment (e.g., re-dry batch under approved rework protocol, replace faulty valve).

Corrective Action (CA): Eliminates the root cause of the current deviation (e.g., add automated SCADA alarm for vacuum drop, revise SOP).

Preventive Action (PA): Proactively prevents the same failure across other reactors, product lines, or plants.

Effectiveness Check: Define measurable verification criteria (e.g., "Zero vacuum-drop deviations across the next 5 consecutive API batches").