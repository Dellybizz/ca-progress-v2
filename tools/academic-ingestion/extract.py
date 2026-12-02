"""Extract a bounded PDF page or page count. Input is authorized PDF bytes on stdin."""
import io
import json
import os
import subprocess
import sys

import fitz
import pdfplumber


def extract(data, page_number):
    with fitz.open(stream=data, filetype="pdf") as document:
        if not 0 < len(document) <= 300 or document.needs_pass:
            raise ValueError("Unsupported PDF")
        if page_number == 0:
            return {"pageCount": len(document)}
        page = document[page_number - 1]
        with pdfplumber.open(io.BytesIO(data)) as source:
            tables = [{"bbox": table.bbox, "rows": table.extract()}
                      for table in source.pages[page_number - 1].find_tables()]
        graphics = [list(image["bbox"]) for image in page.get_image_info()]
        for path in page.get_drawings():
            box = path["rect"]
            if any((fitz.Rect(table["bbox"]) + (-2, -2, 2, 2)).contains(box) for table in tables):
                continue
            graphics.append(list(box))
        lines = []
        for block in page.get_text("dict", sort=True, flags=fitz.TEXTFLAGS_TEXT)["blocks"]:
            for line in block.get("lines", []):
                if any(fitz.Rect(table["bbox"]).contains(fitz.Rect(line["bbox"])) for table in tables):
                    continue
                lines.append({"y": line["bbox"][1], "bbox": line["bbox"],
                              "text": "".join(span["text"] for span in line["spans"]),
                              "spans": [{"text": span["text"], "bbox": span["bbox"], "size": span["size"],
                                         "flags": span["flags"]} for span in line["spans"]]})
        for table in tables:
            lines.append({"y": table["bbox"][1], "table": table})
        native = " ".join(line.get("text", "") for line in lines)
        method = "native"
        if (sum(char.isalnum() for char in native) < 16 and page.get_image_info()) or "\ufffd" in native:
            png = page.get_pixmap(dpi=180).tobytes("png")
            output = subprocess.run(["tesseract", "stdin", "stdout", "--psm", "6"],
                                    input=png, capture_output=True, timeout=45, check=True,
                                    env={**os.environ, "OMP_THREAD_LIMIT": "1"})
            lines = [{"y": None, "text": line} for line in output.stdout.decode().splitlines() if line.strip()]
            method = "ocr"
        else:
            lines.sort(key=lambda line: line["y"])
        return {"page": page_number, "printedLabel": page.get_label() or None,
                "method": method, "confidence": "needs-ocr-review" if method == "ocr" else "native-text",
                "lines": lines, "graphics": graphics, "tables": tables,
                "width": page.rect.width, "height": page.rect.height}


if __name__ == "__main__":
    payload = sys.stdin.buffer.read(12 * 1024 * 1024 + 1)
    if not payload or len(payload) > 12 * 1024 * 1024:
        sys.exit("Unsupported PDF size")
    print(json.dumps(extract(payload, int(sys.argv[1])), ensure_ascii=False))
