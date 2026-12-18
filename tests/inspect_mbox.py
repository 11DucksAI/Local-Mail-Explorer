"""Run after node tests/switch-images.mjs with PyMuPDF installed."""
import fitz
with fitz.open("sample-data/mbox-inline.pdf") as doc:
    assert len(doc)==3
    for page in doc:
        before,=page.search_for("Before")
        after,=page.search_for("After")
        image,=page.get_image_info()
        assert before.y1 <= image["bbox"][1] < image["bbox"][3] <= after.y0
print("PASS combined MBOX PDF with one image between paragraphs on each page")
