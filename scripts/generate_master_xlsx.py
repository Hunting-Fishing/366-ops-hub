"""Generate formatted, formula-driven 366_Business_Projects_Master.xlsx."""
import os
import openpyxl
from openpyxl.styles import Alignment, Font, PatternFill, Border, Side
from openpyxl.utils import get_column_letter

OUT_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "366_Business_Projects_Master.xlsx",
)

NAVY_FILL = PatternFill("solid", fgColor="0F172A")
SUB_FILL = PatternFill("solid", fgColor="E2E8F0")
ALT_FILL = PatternFill("solid", fgColor="F8FAFC")
TASK_FILL = PatternFill("solid", fgColor="ECFEFF")
TOTAL_FILL = PatternFill("solid", fgColor="F1F5F9")

WHITE_BOLD = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
TITLE_FONT = Font(name="Calibri", size=15, bold=True, color="0F172A")
BOLD_FONT = Font(name="Calibri", size=10, bold=True, color="0F172A")
REG_FONT = Font(name="Calibri", size=10, color="1E293B")
LINK_FONT = Font(name="Calibri", size=10, underline="single", color="2563EB")

THIN_BORDER = Border(
    left=Side(style="thin", color="CBD5E1"),
    right=Side(style="thin", color="CBD5E1"),
    top=Side(style="thin", color="CBD5E1"),
    bottom=Side(style="thin", color="CBD5E1"),
)


def style_table(ws, start_row, headers, rows, col_widths):
    for c_idx, h in enumerate(headers, start=1):
        cell = ws.cell(row=start_row, column=c_idx, value=h)
        cell.fill = NAVY_FILL
        cell.font = WHITE_BOLD
        cell.alignment = Alignment(vertical="center", horizontal="left", wrap_text=True)
        cell.border = THIN_BORDER
    ws.row_dimensions[start_row].height = 24

    for r_offset, row_data in enumerate(rows, start=1):
        r = start_row + r_offset
        is_task = len(row_data) > 0 and row_data[0] in ("TASK", "PERMIT")
        fill = TASK_FILL if is_task else (ALT_FILL if r_offset % 2 == 0 else None)
        for c_idx, val in enumerate(row_data, start=1):
            cell = ws.cell(row=r, column=c_idx, value=val)
            cell.font = BOLD_FONT if is_task else REG_FONT
            if fill:
                cell.fill = fill
            cell.alignment = Alignment(vertical="top", wrap_text=True)
            cell.border = THIN_BORDER
        ws.row_dimensions[r].height = 20

    for c_idx, width in enumerate(col_widths, start=1):
        ws.column_dimensions[get_column_letter(c_idx)].width = width
    ws.freeze_panes = f"A{start_row + 1}"


def build_project_sheet(wb, sheet_name, title, subtitle, rows):
    ws = wb.create_sheet(sheet_name)
    ws["A1"] = title
    ws["A1"].font = TITLE_FONT
    ws["A2"] = subtitle
    ws["A2"].font = REG_FONT
    headers = [
        "Type",
        "Task / Permit",
        "Section",
        "Step / Action",
        "Status",
        "Done",
        "Completed By",
        "Completed Date",
        "Notes",
    ]
    widths = [10, 28, 30, 38, 13, 8, 16, 15, 36]
    style_table(ws, 4, headers, rows, widths)
    return ws


def main():
    wb = openpyxl.Workbook()
    dash = wb.active
    dash.title = "Dashboard & Cost Calc"

    dash["A1"] = "366 Industries — Business Projects Master Tracker"
    dash["A1"].font = TITLE_FONT
    dash["A2"] = "Live Mobile App (iPhone & Android):"
    dash["A2"].font = BOLD_FONT
    dash["B2"] = "https://hunting-fishing.github.io/366-ops-hub/"
    dash["B2"].font = LINK_FONT

    dash["A4"] = "FX Rate (PHP per 1 USD):"
    dash["A4"].font = BOLD_FONT
    dash["B4"] = 58.00
    dash["B4"].number_format = "#,##0.00"
    dash["B4"].fill = TASK_FILL
    dash["B4"].border = THIN_BORDER

    dash_headers = [
        "Project",
        "Sheet Tab",
        "Region",
        "Open Items",
        "Completed",
        "Costs (PHP)",
        "Costs (USD)",
        "Combined PHP Equiv",
        "Combined USD Equiv",
    ]
    projects_meta = [
        ("Mobile Apps", "Mobile Apps", "Global (iOS / Android)"),
        ("Water Drilling Company (PH)", "Water Drilling PH", "Philippines"),
        ("Global Government Grants", "Global Grants", "Global"),
        ("Emission Testing Center (PH)", "Emission Center PH", "Philippines"),
    ]

    for c_idx, h in enumerate(dash_headers, start=1):
        cell = dash.cell(row=6, column=c_idx, value=h)
        cell.fill = NAVY_FILL
        cell.font = WHITE_BOLD
        cell.border = THIN_BORDER
    dash.row_dimensions[6].height = 24

    for idx, (pname, tab, region) in enumerate(projects_meta, start=7):
        dash.cell(row=idx, column=1, value=pname).font = BOLD_FONT
        dash.cell(row=idx, column=2, value=tab).font = REG_FONT
        dash.cell(row=idx, column=3, value=region).font = REG_FONT
        dash.cell(row=idx, column=4, value=f"=COUNTIF('{tab}'!F5:F200,\"☐\")")
        dash.cell(row=idx, column=5, value=f"=COUNTIF('{tab}'!F5:F200,\"☑\")")
        dash.cell(row=idx, column=6, value=f"=SUMIFS('Costs & Budget'!E5:E200,'Costs & Budget'!A5:A200,A{idx},'Costs & Budget'!D5:D200,\"PHP\")")
        dash.cell(row=idx, column=7, value=f"=SUMIFS('Costs & Budget'!E5:E200,'Costs & Budget'!A5:A200,A{idx},'Costs & Budget'!D5:D200,\"USD\")")
        dash.cell(row=idx, column=8, value=f"=F{idx}+(G{idx}*$B$4)")
        dash.cell(row=idx, column=9, value=f"=G{idx}+(F{idx}/$B$4)")
        for c_idx in range(1, 10):
            cell = dash.cell(row=idx, column=c_idx)
            cell.border = THIN_BORDER
            if c_idx in (6, 8):
                cell.number_format = "₱#,##0.00"
            elif c_idx in (7, 9):
                cell.number_format = "$#,##0.00"

    tot_row = 11
    dash.cell(row=tot_row, column=1, value="TOTAL ALL PROJECTS").font = BOLD_FONT
    for c_idx in range(1, 10):
        cell = dash.cell(row=tot_row, column=c_idx)
        cell.fill = TOTAL_FILL
        cell.border = THIN_BORDER
        if c_idx >= 4:
            col_l = get_column_letter(c_idx)
            cell.value = f"=SUM({col_l}7:{col_l}10)"
            cell.font = BOLD_FONT
            if c_idx in (6, 8):
                cell.number_format = "₱#,##0.00"
            elif c_idx in (7, 9):
                cell.number_format = "$#,##0.00"

    for c_idx, w in enumerate([30, 20, 22, 12, 12, 16, 16, 20, 20], start=1):
        dash.column_dimensions[get_column_letter(c_idx)].width = w

    build_project_sheet(
        wb,
        "Mobile Apps",
        "Mobile Apps (iOS & Android)",
        "Store accounts, builds, beta testing & submissions",
        [
            ["PERMIT", "Store Accounts & Verification", "", "", "Open", "☐", "", "", "Apple & Google Play verification"],
            ["STEP", "Store Accounts & Verification", "Section 1: Apple Developer & D-U-N-S", "Confirm D-U-N-S number matches legal entity", "Open", "☐", "", "", ""],
            ["STEP", "Store Accounts & Verification", "Section 1: Apple Developer & D-U-N-S", "Enroll in Apple Developer Program ($99/yr)", "Open", "☐", "", "", ""],
            ["STEP", "Store Accounts & Verification", "Section 2: Google Play Console", "Register Google Play Console ($25 one-time)", "Open", "☐", "", "", ""],
            ["STEP", "Store Accounts & Verification", "Section 2: Google Play Console", "Upload government ID / business docs", "Open", "☐", "", "", ""],
            ["STEP", "Store Accounts & Verification", "Section 3: Payout Banking & Tax Forms", "Link payout bank & W-8BEN / W-9", "Open", "☐", "", "", ""],
            ["TASK", "First App Launch Pipeline", "", "", "Open", "☐", "", "", ""],
            ["STEP", "First App Launch Pipeline", "Section 1: Scope & Core Flows", "Lock MVP screens & privacy policy URL", "Open", "☐", "", "", ""],
            ["STEP", "First App Launch Pipeline", "Section 2: TestFlight / Android Beta", "Run iPhone TestFlight & Android internal test", "Open", "☐", "", "", ""],
            ["STEP", "First App Launch Pipeline", "Section 3: App Store Submission", "Upload screenshots & submit for review", "Open", "☐", "", "", ""],
        ],
    )

    build_project_sheet(
        wb,
        "Water Drilling PH",
        "Water Drilling Company (Philippines)",
        "NWRB registration, LGU permits, rig sourcing & test borehole",
        [
            ["PERMIT", "Business & NWRB Permits", "", "", "Open", "☐", "", "", "Mandatory PH permits before drilling"],
            ["STEP", "Business & NWRB Permits", "Section 1: SEC / DTI & BIR", "Reserve business name & file SEC/DTI", "Open", "☐", "", "", ""],
            ["STEP", "Business & NWRB Permits", "Section 1: SEC / DTI & BIR", "Register with BIR RDO (Form 2303 & receipts)", "Open", "☐", "", "", ""],
            ["STEP", "Business & NWRB Permits", "Section 2: Barangay & Mayor's Permit", "Secure Barangay Business Clearance", "Open", "☐", "", "", ""],
            ["STEP", "Business & NWRB Permits", "Section 2: Barangay & Mayor's Permit", "Obtain BFP Fire, Sanitary & Mayor's Permit", "Open", "☐", "", "", ""],
            ["STEP", "Business & NWRB Permits", "Section 3: NWRB Registration", "Apply for NWRB Well Driller Registration", "Open", "☐", "", "", ""],
            ["STEP", "Business & NWRB Permits", "Section 3: NWRB Registration", "Prepare client Water Permit application template", "Open", "☐", "", "", ""],
            ["TASK", "Drilling Rig & Site Launch", "", "", "Open", "☐", "", "", ""],
            ["STEP", "Drilling Rig & Site Launch", "Section 1: Rig & Pipe Sourcing", "Compare rotary/DTH rig quotes & compressors", "Open", "☐", "", "", ""],
            ["STEP", "Drilling Rig & Site Launch", "Section 2: Crew & Safety Gear", "Hire lead driller, helpers & stock PPE", "Open", "☐", "", "", ""],
            ["STEP", "Drilling Rig & Site Launch", "Section 3: Test Borehole & Lab", "Complete test hole & DOH water lab test", "Open", "☐", "", "", ""],
        ],
    )

    build_project_sheet(
        wb,
        "Global Grants",
        "Global Government Grants",
        "Entity readiness, grant portals (SAM.gov, EU, ADB, DOST) & proposals",
        [
            ["PERMIT", "Entity & Grant Portal Readiness", "", "", "Open", "☐", "", "", "Required before applying"],
            ["STEP", "Entity & Grant Portal Readiness", "Section 1: Legal Entity, UEI & DUNS", "Confirm legal entity docs, DUNS & UEI", "Open", "☐", "", "", ""],
            ["STEP", "Entity & Grant Portal Readiness", "Section 2: Portal Registrations", "Complete SAM.gov & Grants.gov profile", "Open", "☐", "", "", ""],
            ["STEP", "Entity & Grant Portal Readiness", "Section 2: Portal Registrations", "Register PIC on EU Funding & Tenders + ADB/DOST", "Open", "☐", "", "", ""],
            ["STEP", "Entity & Grant Portal Readiness", "Section 3: Capability Statement", "Draft 2-page capability statement & financials", "Open", "☐", "", "", ""],
            ["TASK", "First Grant Proposal Package", "", "", "Open", "☐", "", "", ""],
            ["STEP", "First Grant Proposal Package", "Section 1: Target Grant Shortlist", "List top 5 matching grants & deadlines", "Open", "☐", "", "", ""],
            ["STEP", "First Grant Proposal Package", "Section 2: Narrative & Budget", "Write project narrative & itemized budget", "Open", "☐", "", "", ""],
            ["STEP", "First Grant Proposal Package", "Section 3: Submission & Follow-Up", "Submit 48 hrs early & log confirmation ID", "Open", "☐", "", "", ""],
        ],
    )

    build_project_sheet(
        wb,
        "Emission Center PH",
        "Emission Testing Center (Philippines)",
        "DTI PETC accreditation, LTO authorization, bay setup & opening",
        [
            ["PERMIT", "PETC Accreditation & Permits", "", "", "Open", "☐", "", "", "DTI / LTO / DENR / LGU"],
            ["STEP", "PETC Accreditation & Permits", "Section 1: DTI PETC & Calibration", "Select DTI-certified gas analyzer & opacimeter", "Open", "☐", "", "", ""],
            ["STEP", "PETC Accreditation & Permits", "Section 1: DTI PETC & Calibration", "Complete DTI PETC inspection & accreditation", "Open", "☐", "", "", ""],
            ["STEP", "PETC Accreditation & Permits", "Section 2: LTO & IT Provider", "Contract LTO-accredited PETC IT Service Provider", "Open", "☐", "", "", ""],
            ["STEP", "PETC Accreditation & Permits", "Section 2: LTO & IT Provider", "Apply for LTO Authorization & surety bond", "Open", "☐", "", "", ""],
            ["STEP", "PETC Accreditation & Permits", "Section 3: LGU, BFP & DENR", "Barangay, Mayor's Permit, BFP & DENR CNC", "Open", "☐", "", "", ""],
            ["TASK", "Facility & Opening Operations", "", "", "Open", "☐", "", "", ""],
            ["STEP", "Facility & Opening Operations", "Section 1: Site & Drive-Through Bay", "Verify lot near LTO, install bay markings & CCTV", "Open", "☐", "", "", ""],
            ["STEP", "Facility & Opening Operations", "Section 2: TESDA Technicians", "Hire TESDA NC-certified emission techs & encoder", "Open", "☐", "", "", ""],
            ["STEP", "Facility & Opening Operations", "Section 3: Dry Run & Opening", "Test LTO data transmission & set opening date", "Open", "☐", "", "", ""],
        ],
    )

    dir_ws = wb.create_sheet("Contacts & Open Days")
    dir_ws["A1"] = "People to Talk To & Places Open Days"
    dir_ws["A1"].font = TITLE_FONT
    dir_headers = [
        "Project",
        "Type",
        "Name / Office",
        "Role / Address",
        "Open Days",
        "Open Hours",
        "Phone / Email",
        "Notes",
    ]
    dir_rows = [
        ["Mobile Apps", "Place", "App Store Connect", "https://appstoreconnect.apple.com", "Mon-Sun", "24/7 Online", "", "Review 24-48h"],
        ["Mobile Apps", "Place", "Google Play Console", "https://play.google.com/console", "Mon-Sun", "24/7 Online", "", "Closed testing check"],
        ["Water Drilling Company (PH)", "Place", "NWRB Office", "NIA Building, EDSA, Quezon City", "Mon, Tue, Wed, Thu, Fri", "8:00 AM - 5:00 PM", "", "Bring equipment list"],
        ["Water Drilling Company (PH)", "Place", "DENR-EMB Regional", "Regional EMB Office", "Mon, Tue, Wed, Thu, Fri", "8:00 AM - 5:00 PM", "", "CNC / ECC"],
        ["Water Drilling Company (PH)", "Place", "LGU BPLO & BIR RDO", "City / Municipal Hall & RDO", "Mon, Tue, Wed, Thu, Fri", "8:00 AM - 5:00 PM", "", "Mayor's Permit & COR"],
        ["Global Government Grants", "Place", "SAM.gov / Grants.gov", "https://sam.gov", "Mon, Tue, Wed, Thu, Fri", "8:00 AM - 8:00 PM ET", "", "UEI & federal entity"],
        ["Global Government Grants", "Place", "EU Funding Portal", "https://ec.europa.eu/info/funding-tenders", "Mon, Tue, Wed, Thu, Fri", "9:00 AM - 5:00 PM CET", "", "PIC registration"],
        ["Emission Testing Center (PH)", "Place", "DTI Regional Office", "DTI Accreditation Desk", "Mon, Tue, Wed, Thu, Fri", "8:00 AM - 5:00 PM", "", "PETC accreditation"],
        ["Emission Testing Center (PH)", "Place", "LTO District Office", "Target LTO District Office", "Mon, Tue, Wed, Thu, Fri", "8:00 AM - 5:00 PM", "", "PETC authorization"],
        ["Emission Testing Center (PH)", "Place", "LGU BPLO & BFP", "City Hall & Fire Station", "Mon, Tue, Wed, Thu, Fri", "8:00 AM - 5:00 PM", "", "Fire Safety & Mayor's"],
    ]
    style_table(dir_ws, 4, dir_headers, dir_rows, [28, 10, 26, 34, 24, 20, 20, 30])

    cost_ws = wb.create_sheet("Costs & Budget")
    cost_ws["A1"] = "Project Costs & Budget (Auto-Calculated to PHP & USD)"
    cost_ws["A1"].font = TITLE_FONT
    cost_headers = [
        "Project",
        "Cost Item",
        "Category",
        "Currency",
        "Amount",
        "Status",
        "Paid By",
        "Paid Date",
        "PHP Equiv",
        "USD Equiv",
        "Notes",
    ]
    cost_rows = [
        ["Mobile Apps", "Apple Developer Program (Annual)", "Accounts", "USD", 99, "estimated", "", "", "=IF(D5=\"PHP\",E5,E5*'Dashboard & Cost Calc'!$B$4)", "=IF(D5=\"USD\",E5,E5/'Dashboard & Cost Calc'!$B$4)", "Yearly renewal"],
        ["Mobile Apps", "Google Play Developer Account", "Accounts", "USD", 25, "estimated", "", "", "=IF(D6=\"PHP\",E6,E6*'Dashboard & Cost Calc'!$B$4)", "=IF(D6=\"USD\",E6,E6/'Dashboard & Cost Calc'!$B$4)", "One-time fee"],
        ["Water Drilling Company (PH)", "SEC / DTI & BIR Initial Filing", "Permits", "PHP", 15000, "estimated", "", "", "=IF(D7=\"PHP\",E7,E7*'Dashboard & Cost Calc'!$B$4)", "=IF(D7=\"USD\",E7,E7/'Dashboard & Cost Calc'!$B$4)", "Entity & tax reg"],
        ["Water Drilling Company (PH)", "NWRB Well Driller Registration", "Permits", "PHP", 30000, "estimated", "", "", "=IF(D8=\"PHP\",E8,E8*'Dashboard & Cost Calc'!$B$4)", "=IF(D8=\"USD\",E8,E8/'Dashboard & Cost Calc'!$B$4)", "Filing & notarization"],
        ["Water Drilling Company (PH)", "Rig & Tooling Mobilization Reserve", "Equipment", "PHP", 350000, "estimated", "", "", "=IF(D9=\"PHP\",E9,E9*'Dashboard & Cost Calc'!$B$4)", "=IF(D9=\"USD\",E9,E9/'Dashboard & Cost Calc'!$B$4)", "Update with final quote"],
        ["Global Government Grants", "Notarization, Translation & CPA Review", "Compliance", "USD", 500, "estimated", "", "", "=IF(D10=\"PHP\",E10,E10*'Dashboard & Cost Calc'!$B$4)", "=IF(D10=\"USD\",E10,E10/'Dashboard & Cost Calc'!$B$4)", "Certified grant docs"],
        ["Emission Testing Center (PH)", "Gas Analyzer & Opacimeter Package", "Equipment", "PHP", 650000, "estimated", "", "", "=IF(D11=\"PHP\",E11,E11*'Dashboard & Cost Calc'!$B$4)", "=IF(D11=\"USD\",E11,E11/'Dashboard & Cost Calc'!$B$4)", "DTI-compliant gear"],
        ["Emission Testing Center (PH)", "DTI & LTO Accreditation / Bond", "Permits", "PHP", 85000, "estimated", "", "", "=IF(D12=\"PHP\",E12,E12*'Dashboard & Cost Calc'!$B$4)", "=IF(D12=\"USD\",E12,E12/'Dashboard & Cost Calc'!$B$4)", "Accreditation & surety"],
        ["Emission Testing Center (PH)", "Testing Bay Fit-Out & IT Setup", "Facility", "PHP", 250000, "estimated", "", "", "=IF(D13=\"PHP\",E13,E13*'Dashboard & Cost Calc'!$B$4)", "=IF(D13=\"USD\",E13,E13/'Dashboard & Cost Calc'!$B$4)", "Driveway & booth"],
    ]
    style_table(cost_ws, 4, cost_headers, cost_rows, [28, 34, 14, 10, 14, 12, 14, 14, 16, 16, 26])
    for r in range(5, 14):
        cost_ws.cell(row=r, column=5).number_format = "#,##0.00"
        cost_ws.cell(row=r, column=9).number_format = "₱#,##0.00"
        cost_ws.cell(row=r, column=10).number_format = "$#,##0.00"

    wb.save(OUT_PATH)
    print(f"Generated {OUT_PATH}")


if __name__ == "__main__":
    main()
