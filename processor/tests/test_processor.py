import os
import tempfile
import fitz
from fastapi.testclient import TestClient

from app.image_preprocessor import preprocess_image_for_ocr
from app.main import app
from app.pdf_extractor import extract_pdf_page, get_pdf_page_count


def test_pdf_extraction_and_rendering():
    with tempfile.TemporaryDirectory() as tmpdir:
        pdf_path = os.path.join(tmpdir, "sample.pdf")
        doc = fitz.open()
        page1 = doc.new_page()
        page1.insert_text(
            (72, 72),
            "Gradient descent minimizes the loss function iteratively using learning rate alpha.",
        )
        page2 = doc.new_page()
        page2.insert_text(
            (72, 72),
            "Backpropagation computes gradients via the chain rule across neural network layers.",
        )
        doc.save(pdf_path)
        doc.close()

        assert get_pdf_page_count(pdf_path) == 2

        out_png = os.path.join(tmpdir, "page1.png")
        res1 = extract_pdf_page(pdf_path, 1, out_png)
        assert res1.page_number == 1
        assert "Gradient descent" in res1.text
        assert res1.needs_ocr is False
        assert os.path.exists(out_png)
        assert len(res1.blocks) > 0


def test_opencv_preprocessing():
    with tempfile.TemporaryDirectory() as tmpdir:
        src = os.path.join(tmpdir, "note.png")
        dst = os.path.join(tmpdir, "note_clean.png")

        import cv2
        import numpy as np

        img = np.full((300, 600, 3), 240, dtype=np.uint8)
        cv2.putText(img, "Neural Networks", (40, 150), cv2.FONT_HERSHEY_SIMPLEX, 1.4, (20, 20, 20), 3)
        cv2.imwrite(src, img)

        w, h = preprocess_image_for_ocr(src, dst)
        assert os.path.exists(dst)
        assert w >= 600
        assert h >= 300


def test_fastapi_endpoints():
    client = TestClient(app)
    res = client.get("/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ok"
    assert data["ocr_engine"] == "paddleocr"
