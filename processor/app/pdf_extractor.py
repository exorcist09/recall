from dataclasses import dataclass
from typing import List
import fitz  # PyMuPDF

from .ocr.base import OCRBlock

MIN_DIGITAL_TEXT_LEN = 30


@dataclass
class ExtractedPDFPage:
    page_number: int
    width: float
    height: float
    text: str
    needs_ocr: bool
    blocks: List[OCRBlock]


def get_pdf_page_count(pdf_path: str) -> int:
    with fitz.open(pdf_path) as doc:
        return len(doc)


def extract_pdf_page(
    pdf_path: str, page_number: int, render_output_path: str, dpi: int = 200
) -> ExtractedPDFPage:
    """
    Extracts embedded text, page dimensions, and line bounding boxes using PyMuPDF.
    Always renders the page PNG to render_output_path so the original page image
    remains available for verification and OCR if needed.
    """
    with fitz.open(pdf_path) as doc:
        if page_number < 1 or page_number > len(doc):
            raise ValueError(f"Invalid page_number {page_number} for {pdf_path}")

        page = doc.load_page(page_number - 1)
        rect = page.rect
        width = float(rect.width)
        height = float(rect.height)

        page_dict = page.get_text("dict")
        lines: List[str] = []
        blocks: List[OCRBlock] = []

        for b in page_dict.get("blocks", []):
            if b.get("type") != 0:
                continue
            for line in b.get("lines", []):
                spans = line.get("spans", [])
                line_text = "".join(s.get("text", "") for s in spans).strip()
                if not line_text:
                    continue
                bbox = line.get("bbox", [0, 0, 0, 0])
                lines.append(line_text)
                blocks.append(
                    OCRBlock(
                        x1=float(bbox[0]),
                        y1=float(bbox[1]),
                        x2=float(bbox[2]),
                        y2=float(bbox[3]),
                        text=line_text,
                        confidence=1.0,
                        block_type="digital_line",
                    )
                )

        text = "\n".join(lines).strip()
        needs_ocr = len(text) < MIN_DIGITAL_TEXT_LEN

        pix = page.get_pixmap(dpi=dpi, alpha=False)
        pix.save(render_output_path)

        return ExtractedPDFPage(
            page_number=page_number,
            width=width,
            height=height,
            text=text,
            needs_ocr=needs_ocr,
            blocks=blocks,
        )
