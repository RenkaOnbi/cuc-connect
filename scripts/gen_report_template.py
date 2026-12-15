from docx import Document
from docx.shared import Pt, RGBColor

doc = Document()

t = doc.add_heading("Court Users' Committee - Quarterly Report / Minutes", level=0)

p = doc.add_paragraph()
run = p.add_run(
    "This template is a guide only. There are no formatting rules - adapt it as your committee "
    "sees fit, then copy the text into the CUC Connect online form (there is no file to upload back)."
)
run.italic = True
run.font.size = Pt(9)
run.font.color.rgb = RGBColor(0x5b, 0x6b, 0x7b)

doc.add_paragraph()
for label in [
    "Station / CUC:",
    "County:",
    "Reporting period (e.g. Q4 2026):",
    "Date of meeting:",
    "Members present:",
    "Quorum met (Yes/No):",
]:
    para = doc.add_paragraph()
    r = para.add_run(label + " ")
    r.bold = True
    para.add_run("________________________")

sections = [
    ("1. Attendance", "List members present and apologies."),
    ("2. Agenda", "The items set for the meeting."),
    ("3. Deliberations and key discussions", "What was discussed, by agenda item."),
    ("4. Resolutions and action points", "Decisions made, who is responsible, and by when."),
    ("5. Matters to escalate to NCAJ", "Issues the committee cannot resolve on its own."),
    ("6. Date of next meeting", ""),
]
for title, hint in sections:
    doc.add_heading(title, level=2)
    if hint:
        g = doc.add_paragraph()
        gr = g.add_run(hint)
        gr.italic = True
        gr.font.size = Pt(9)
        gr.font.color.rgb = RGBColor(0x8a, 0x97, 0xa4)
    doc.add_paragraph("")

doc.save("/home/claude/cuc-connect/src/report-template.docx")
print("report template saved")
