"""Optional independent verification after node tests/pdf.mjs. Requires PyMuPDF."""
from pathlib import Path
import fitz
root=Path('sample-data')
merged=fitz.open(root/'formatted.pdf')
plain=fitz.open(root/'plain.pdf')
text=''.join(page.get_text() for page in merged)
for i in range(115):
 assert text.count(f'Entry {i:03d} end')==1, i
for i in range(1,4):
 assert text.count(f'Final line {i}')==1
assert all(len(p.get_links())==1 for p in merged)
assert all(not p.get_links() and not p.get_images() for p in plain)
assert 'Jane Smith' not in ''.join(p.get_text() for p in plain)
assert len(merged)==sum(len(fitz.open(root/f'split{i}.pdf')) for i in range(3))
n=0
for i in range(3):
 split=fitz.open(root/f'split{i}.pdf')
 assert f'Trip number {i+1}' in split[0].get_text()
 assert len(split[0].get_image_info())==1
 assert len(split[0].get_drawings())>=5
 assert any('Bold' in f[3] for f in split[0].get_fonts())
 for page in split:
  assert page.get_text().split('Exported with')[0]==merged[n].get_text().split('Exported with')[0]
  assert [img['digest'] for img in page.get_image_info(hashes=True)]==[img['digest'] for img in merged[n].get_image_info(hashes=True)]
  n+=1
print('PASS exact paragraphs, selectable text, page breaks, table decorations, bold font, image hashes, plain mode, footer links')
