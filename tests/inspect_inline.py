"""Run after node tests/inline.mjs with PyMuPDF installed."""
import fitz
for i in range(3):
    with fitz.open(f"sample-data/placement-{i}.pdf") as doc:
        page=doc[0]
        before,=page.search_for("Before the picture")
        after,=page.search_for("After the picture")
        image,=page.get_image_info()
        assert before.y1 <= image["bbox"][1] < image["bbox"][3] <= after.y0
print("PASS one picture between original paragraphs in each of three PDF exports")
