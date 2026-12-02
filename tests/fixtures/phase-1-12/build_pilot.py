"""Generate synthetic, wholly project-authored pilot papers and branded previews."""
from pathlib import Path

import fitz
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor, white

root = Path(__file__).parent
NAVY = HexColor("#14283F")
GOLD = HexColor("#C8A66A")
law = [
    "Synthetic Corporate and Other Laws paper",
    "GENERAL INSTRUCTIONS TO CANDIDATES",
    "Answer both questions. The statutory rule below is fictional.",
    "Section A",
    "Case Scenario I",
    "Fixture Rule 7 grants 15 days to file the notice.",
    "Q1. How many days does Fixture Rule 7 allow? (2 Marks)",
    "(A) 10 days",
    "(B) 15 days",
    "(C) 20 days",
    "(D) 30 days",
    "Section B",
    "Q2. Explain the effect of timely filing. (4 Marks)",
    "Q2(a) Apply the fictional rule to a filing made after 12 days. (4 Marks)",
]
answers = [
    "Synthetic Corporate and Other Laws suggested answers",
    "Q1. B. The fictional rule allows 15 days.",
    "Q2. A filing made within the stated period is timely.",
    "Q2(a) Filing after 12 days is within the 15-day window.",
]


def text_pdf(filename, lines):
    pdf = canvas.Canvas(str(root / filename), pagesize=(595, 842), invariant=True)
    y = 784
    for index, line in enumerate(lines):
        uppercase_heading = line.startswith(("Section", "GENERAL", "Case Scenario"))
        if uppercase_heading:
            y -= 9
        pdf.setFillColor(NAVY)
        pdf.setFont("Times-Bold" if index == 0 or uppercase_heading else "Times-Roman", 14 if index == 0 else 12)
        pdf.drawString(52, y, line)
        y -= 24
    pdf.save()


def preview(name, title, label, sources):
    cover = root / ".temporary-cover.pdf"
    c = canvas.Canvas(str(cover), pagesize=(595, 842), invariant=True)
    c.setFillColor(NAVY)
    c.rect(0, 0, 595, 842, fill=1, stroke=0)
    c.setFillColor(GOLD)
    c.rect(48, 688, 499, 3, fill=1, stroke=0)
    c.setFillColor(white)
    c.setFont("Times-Bold", 25)
    c.drawString(48, 732, "CA PROGRESS")
    c.setFont("Times-Roman", 20)
    c.drawString(48, 625, title)
    c.setFont("Times-Roman", 14)
    c.drawString(48, 587, label)
    c.drawString(48, 553, "Synthetic fixture for private pilot review")
    c.setFillColor(GOLD)
    c.rect(48, 420, 155, 34, fill=1, stroke=0)
    c.setFillColor(NAVY)
    c.drawString(58, 431, "View Original PDF")
    c.save()
    with fitz.open(cover) as out:
        with fitz.open(sources[0]) as original_paper, fitz.open(sources[1]) as original_answer:
            out.insert_pdf(original_paper)
            body = out[1]
            bounds = fitz.Rect()
            for block in original_answer[0].get_text("blocks"):
                bounds |= fitz.Rect(block[:4])
            bottom = max(block[3] for block in body.get_text("blocks"))
            if bottom + 30 + bounds.height > 798:
                raise ValueError("Pilot answers do not fit on review page")
            body.show_pdf_page(fitz.Rect(bounds.x0, bottom + 30, bounds.x1, bottom + 30 + bounds.height),
                               original_answer, 0, clip=bounds)
        original_start = len(out)
        for index in range(1, original_start):
            p = out[index]
            p.insert_text((49, 815), "CA PROGRESS", fontsize=7, color=(0.16, 0.28, 0.40))
            p.insert_text((130, 490), "CA PROGRESS", fontsize=49, color=(0.96, 0.97, 0.98), overlay=False)
        for source in sources:
            with fitz.open(source) as pdf:
                out.insert_pdf(pdf)
        out[0].insert_link({"kind": fitz.LINK_GOTO, "from": fitz.Rect(48, 388, 203, 422), "page": original_start})
        out.set_metadata({"title": title, "author": "CA Progress pilot fixture", "subject": label})
        out.save(root / name, garbage=4, deflate=True)
    cover.unlink()


text_pdf("law-rtp.pdf", law)
text_pdf("law-mtp-series-2.pdf", [line.replace("15", "20").replace("(C) 20 days", "(C) 25 days") for line in law])
text_pdf("law-suggested-answers.pdf", answers)
text_pdf("law-mtp-suggested-answers.pdf", [line.replace("15", "20") for line in answers])
accounting = root.parent / "phase-1-05"
preview("accounting-pyq-pilot-preview.pdf", "Advanced Accounting - Paper 1", "May 2026 synthetic PYQ",
        [accounting / "paper.pdf", accounting / "answer.pdf"])
preview("law-rtp-pilot-preview.pdf", "Corporate and Other Laws - Paper 2", "September 2026 synthetic RTP",
        [root / "law-rtp.pdf", root / "law-suggested-answers.pdf"])
