import os
import tempfile
from dataclasses import asdict
from typing import List, Optional

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from .embedder import NomicEmbedder
from .image_preprocessor import preprocess_image_for_ocr
from .ocr.base import OCREngine
from .ocr.paddle_engine import PaddleOCREngine
from .pdf_extractor import extract_pdf_page, get_pdf_page_count

app = FastAPI(title="Recall Document Processor", version="0.1.0")

_ocr_engine: OCREngine = PaddleOCREngine(lang="en")
_embedder = NomicEmbedder(
    os.environ.get("RECALL_EMBEDDING_MODEL", "nomic-ai/nomic-embed-text-v1.5")
)


class PDFInfoRequest(BaseModel):
    pdf_path: str


class PDFPageRequest(BaseModel):
    pdf_path: str
    page_number: int
    render_output_path: str
    dpi: int = 200


class ImageProcessRequest(BaseModel):
    image_path: str
    preprocessed_output_path: Optional[str] = None


class EmbedRequest(BaseModel):
    texts: List[str]
    is_query: bool = False


@app.get("/health")
def health():
    return {
        "status": "ok",
        "ocr_engine": _ocr_engine.name,
        "embedding_model": _embedder.model_name,
    }


@app.post("/process/pdf-info")
def pdf_info(req: PDFInfoRequest):
    if not os.path.exists(req.pdf_path):
        raise HTTPException(status_code=404, detail="PDF file not found")
    return {"page_count": get_pdf_page_count(req.pdf_path)}


@app.post("/process/pdf-page")
def process_pdf_page(req: PDFPageRequest):
    if not os.path.exists(req.pdf_path):
        raise HTTPException(status_code=404, detail="PDF file not found")

    os.makedirs(os.path.dirname(req.render_output_path), exist_ok=True)
    extracted = extract_pdf_page(
        req.pdf_path, req.page_number, req.render_output_path, dpi=req.dpi
    )

    if not extracted.needs_ocr:
        return {
            "page_number": extracted.page_number,
            "width": extracted.width,
            "height": extracted.height,
            "text": extracted.text,
            "ocr_status": "not_needed",
            "ocr_confidence": 1.0,
            "ocr_engine": "pymupdf",
            "blocks": [asdict(b) for b in extracted.blocks],
        }

    # Scanned PDF page: preprocess rendered PNG with OpenCV and run PaddleOCR
    with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as tmp:
        tmp_path = tmp.name
    try:
        preprocess_image_for_ocr(req.render_output_path, tmp_path)
        ocr_res = _ocr_engine.recognize(tmp_path)
        return {
            "page_number": extracted.page_number,
            "width": extracted.width,
            "height": extracted.height,
            "text": ocr_res.text,
            "ocr_status": "completed",
            "ocr_confidence": ocr_res.confidence,
            "ocr_engine": ocr_res.engine,
            "blocks": [asdict(b) for b in ocr_res.blocks],
        }
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)


@app.post("/process/image")
def process_image(req: ImageProcessRequest):
    if not os.path.exists(req.image_path):
        raise HTTPException(status_code=404, detail="Image file not found")

    tmp_path = None
    out_path = req.preprocessed_output_path
    if not out_path:
        tmp = tempfile.NamedTemporaryFile(suffix=".png", delete=False)
        out_path = tmp.name
        tmp_path = tmp.name
        tmp.close()
    else:
        os.makedirs(os.path.dirname(out_path), exist_ok=True)

    try:
        width, height = preprocess_image_for_ocr(req.image_path, out_path)
        ocr_res = _ocr_engine.recognize(out_path)
        return {
            "width": width,
            "height": height,
            "text": ocr_res.text,
            "ocr_status": "completed",
            "ocr_confidence": ocr_res.confidence,
            "ocr_engine": ocr_res.engine,
            "blocks": [asdict(b) for b in ocr_res.blocks],
        }
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.remove(tmp_path)


@app.post("/embed")
def embed(req: EmbedRequest):
    vectors = _embedder.embed_texts(req.texts, is_query=req.is_query)
    return {"vectors": vectors, "dimension": len(vectors[0]) if vectors else 768}
