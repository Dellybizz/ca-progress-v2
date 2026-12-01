"""Create synthetic exam and answer PDFs for the private ingestion fixture."""
from pathlib import Path
from reportlab.pdfgen import canvas

root = Path(__file__).parent
pdf = canvas.Canvas(str(root / "paper.pdf"), pagesize=(595, 842), invariant=True)
pdf.setFont("Times-Roman", 12)
for y, text in [
    (790, "Synthetic Advanced Accounting paper"),
    (766, "GENERAL INSTRUCTIONS TO CANDIDATES"),
    (748, "Answer all questions. Show working notes."),
    (716, "Section A"),
    (690, "Case Scenario I"),
    (672, "On 1 April 2026, Atlas Ltd purchased equipment for INR 90,000."),
    (636, "Q1. Calculate straight-line depreciation. (2 Marks)"),
    (610, "(A) INR 9,000"),
    (590, "(B) INR 18,000"),
    (570, "(C) INR 27,000"),
    (550, "(D) INR 36,000"),
    (498, "Section B"),
    (470, "Q2. Prepare the equipment schedule. (4 Marks)"),
    (446, "Q2(a) Show costs. (4 Marks)"),
    (422, "Q2(a)(i) Use the figures below. (4 Marks)"),
    (326, "Depreciation = (Cost - Residual value) / Useful life."),
    (302, "* Amounts are stated in INR."),
    (274, "Figure 1. Movement of equipment"),
]:
    pdf.drawString(45, y, text)
for y in (402, 382, 362):
    pdf.line(45, y, 380, y)
for x in (45, 255, 380):
    pdf.line(x, 362, x, 402)
for x, y, text in ((55, 388, "Particulars"), (270, 388, "Amount"), (55, 368, "Equipment"), (270, 368, "90,000")):
    pdf.drawString(x, y, text)
for x, title in ((48, "Purchase"), (246, "Asset register")):
    pdf.rect(x, 213, 110, 35)
    pdf.drawString(x + 12, 226, title)
pdf.line(158, 230, 246, 230)
pdf.line(246, 230, 238, 235)
pdf.line(246, 230, 238, 225)
pdf.save()

answer = canvas.Canvas(str(root / "answer.pdf"), pagesize=(595, 842), invariant=True)
answer.setFont("Times-Roman", 12)
for y, text in ((790, "Synthetic suggested answers"), (746, "Q1. (B) INR 18,000."),
                (708, "Q2. Equipment is recorded in the schedule."),
                (686, "Q2(a) Use the cost column."),
                (664, "Q2(a)(i) Equipment cost is INR 90,000.")):
    answer.drawString(45, y, text)
answer.save()
