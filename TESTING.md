# Test coverage · 0.4.1

Tested under Linux in headless Chromium 158.0.8127.0 with an offline file URL unless stated. No private archive was accessed. Tests are bounded workflow checks, not proof of general format compatibility.

## Passed

- Synthetic 105-message MBOX, clean copy with 53 retained messages compared byte for byte, and 80-message streamed ZIP. The save test intercepts a localhost page in Playwright, replaces the native file chooser with an origin-private file handle and uses real Chromium writable streams. A repeat write to the nonempty file was refused. The browser fallback was separately tested by disabling the picker.
- Exact EML selection, selected MBOX records, attachment ZIP contents, EML ZIP, separate PDF ZIP, merged PDF, CSV, undo and range selection. Independent PDF inspection confirmed two pages and accented text.
- Three EML files with a duplicate. Indexed body search returned one expected result, all three cached entries were reused on reopen, and the erase command completed. Duplicate view isolated one extra occurrence. Mixed-type selection and a malformed PST were rejected.
- File drop by content, MBOX full text, keyboard search/selection/navigation, restricted HTML, Spanish and English, light and dark, and component credits. No external requests seen during the tested offline reading flows.
- No horizontal document overflow at widths 390, 768 and 1280 in the tested inbox. Automated axe-core WCAG 2.0 and 2.1 A/AA checks found no violations on welcome, Help, light inbox, dark inbox and Export. This is not an accessibility certification.
- Sparse 3 GiB MBOX with three messages, a separator spanning the 4 MiB chunk boundary and a readable final message beyond 2 GiB. A separate 168,103-message synthetic test (~110 MiB) passed load, header filtering and sender analysis. Cancellation also passed. Neither test reproduces a dense 24 GB mailbox.
- Public sample conversion counts after export and MBOX reopen: PST 71/71, OST 183/183, MSG 1/1. Preview and individual reconstructed EML checked on each. Counts are relative to what this reader found, not an independent reference count or a comparison of every field.

## Public fixtures

These files are excluded from the distribution. For optional Outlook checks, put only the following upstream test files under fixtures, verify SHA-256 and run npm run outlook after building. Never use personal mail in the test tree.

| File | SHA-256 |
| --- | --- |
| [enron.pst](https://github.com/epfromer/pst-extractor/blob/7d08ef9bc7112c23275fa948306c76bba6e24fba/example/testdata/enron.pst) | 6152489de3472be6f1f840935d34b6dbf5f62b025dd015929ea9cf66eb5a5b46 |
| [pstextractortest@outlook.com.ost](https://github.com/epfromer/pst-extractor/blob/7d08ef9bc7112c23275fa948306c76bba6e24fba/example/testdata/pstextractortest@outlook.com.ost) | daacd8d441428634e103b7c1e37fe1e5909256cc917551667049b5e84dfcf5f0 |
| [test.msg](https://github.com/HiraokaHyperTools/msgreader/blob/3ac08a088d32f120e3ec4e8e917a26820d24dc3e/data/test.msg) | 3a664ca8394869aad410a7188d0417b30b1b6306ad4c2b208590c2edbf5c2124 |

## Before a public release

Review in macOS Chrome and Windows Edge with real native save and print dialogs. Check a known mailbox in Outlook alongside the app, including folders, attachments, non-Latin characters, dates, and an incomplete OST. Verify available disk space and compare originals and exports. Run manual keyboard and screen reader checks.

PST output was investigated separately. The bundled parser only reads the Outlook data store. Creating one requires writing the node database, tables, properties and messaging structures described in [MS-PST](https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-pst/de4157d3-fc53-4aec-81be-d1659c8a2302). No browser writer with validated Outlook interoperability was identified for this build. A future writer needs import and attachment round trips in actual Outlook. OLM is outside this review.

## RC2 layout and interaction checks

The desktop tests cover the footer and attached duck, dragging and keyboard resizing of both dividers, reset and persistence, arrow navigation across a page boundary and search input focus. The optional PST fixture checks measured progress and hidden Outlook root prefixes. The scale test checks the footer during MBOX scanning and captures both themes using synthetic data.

## RC3 reader and export checks

The synthetic EML test checks a CID attachment, a base64 image, a blocked remote pixel, PDF/Word/Excel icons, HTML and text switching, print visibility and PDF link annotations with attribution enabled and disabled. The Help check covers collapsed notices and both languages. Feedback links were inspected locally without submitting an issue. The sample archives do not establish support for every Outlook image encoding.

Help was checked at 1280 and 390 px in Spanish and English. The close button remained available after expanding a nested license and scrolling to the end. Backdrop dismissal, Escape and navigation directly to the Takeout article passed.

## RC4 PDF and filename checks

- Run npm test for the browser suite. The formatted batch test generates three synthetic emails with identical subjects, sender and UTC dates. Two use CID images (PNG and JPEG), and one uses an inline PNG data URL. The first contains 115 numbered paragraphs.
- The combined output had seven pages. Three individual PDFs totaled seven pages. An independent check with Python and PyMuPDF (python tests/inspect_pdf.py) compared text and image digests page by page, counted each paragraph exactly once, and checked table decoration, bold text, per-message page starts, credit links and unbranded plain mode. A rendered page was also inspected visually. These checks do not establish pixel fidelity across email clients.
- Confirmed subject-only EML exports with numbered duplicates and byte-identical source messages, reserved-name handling, filename preview, disabled confirmation with no fields, cancellation, and Spanish mobile dialog width.
- Optional node tests/outlook-pdf.mjs with the above fixtures tested three PST messages (three pages), three OST messages (three pages), and one MSG (two pages). This check confirms PDF generation and page counts only.
- No production data, private messages or external conversion services were used. Tests used headless Chromium on Linux. Native macOS file dialogs and browser print are still pending manual verification.

## RC5 footer checks

The app shows the package version in Help and the footer. Chromium checks cover the link destination and new tab, English and Spanish, desktop and mobile widths, both themes, and absence of automatic network requests. No repository action was taken.

## RC6 offline release history

With browser networking disabled, tests/history.mjs checks keyboard activation, the current version, entry and change counts, opening the oldest entry, focus return, English and Spanish origin stories and preservation of an open message. Desktop light and mobile dark views passed. Help, footer and automated accessibility checks passed, including the open history dialog.

## RC7 Outlook hierarchy and loading

The public PST fixture has an empty parent, a child containing one item and 70 more items in descendants. Folder selection showed 1 or 71 according to the checkbox, and the branch ZIP contained 71 EML files. The OST fixture showed 9 items in Calendar, 160 in its child and 169 combined. These are readable archive items, not validated calendar or contact records. Synthetic data covered identical names on separate branches and a name with a slash. A delayed worker test checked the counting stage, elapsed time and cancellation in English and Spanish. The full browser suite, accessibility checks including the folder view, Outlook conversion and scale checks passed under headless Chromium. No private PST was used.

## RC8 export dialog and suggested filenames

The 64-message synthetic MBOX regression in tests/naming.mjs checks the date, sender, subject and count, subject-only naming, and an explicit custom filename with a slash and .pdf extension. A test substitute for showSaveFilePicker records the suggested name before cancellation. The browser download path generated a 64-page PDF and its filename matched the preview. Actual macOS Save As was not automated. The test also checks attachment-label alignment and the center of the Export icon and text at 1440 and 390 pixels, plus Help links and voluntary wording in both languages. The MIT file was compared byte for byte with RC7.

## RC9 newsletter layout

The same synthetic Spanish newsletter with a nested 14-pixel column produced two pages in RC8 and one page in RC9. The reader body height at test width dropped from 358 to 251 pixels. The full sentence, remote image alternative text, final paragraph and a separate price table were verified. No HTTP requests were observed. The original source email for the reported issue was unavailable, so its image references and exact output remain unverified.

## RC10 keyboard selection and row appearance

The offline keyboard test checks Space and X, repeat handling, selection across page boundaries, native checkboxes, focus retention, typing spaces in search and activating Help. The three row states were checked in both themes with synthetic mail. The dark-mode list was also inspected visually. The newsletter regression from RC9 remains in the suite. No private mailbox was used.

## RC11 image check

Run `node tests/pictures.mjs` with the pinned public PST and OST fixtures above. Offline Chromium verified local pictures in six of seven PST candidate messages and displayed a decoded image in all six after filtering. The remaining GIF-named file contains a text placeholder. In the OST, five of seven candidates had decodable pictures. The welcome message showed ten inline images and one additional local photo. The separate JPEG message displayed its picture below the body. The test failed on any HTTP(S) request or browser error. No private PST was tested.

## RC12 inline placement

Run `node tests/inline.mjs` and `python tests/inspect_inline.py` with PyMuPDF. Three offline synthetic EML cases exercise a CID containing a filename with an encoded suffix, a relative path and an Outlook conditional VML image. Each included an external URL with the same basename. The local image appeared exactly once in the expected paragraph. Each PDF contained one image between the preceding and following text blocks. The resolver rejected an ambiguous filename and preferred an exact ID. Public Outlook fixture checks found six attachment-only PST messages and one inline OST message with ten images in the body and one extra photo. No private PST was accessed.

## RC13 MBOX and file switching

Run `node tests/switch-images.mjs` and `python tests/inspect_mbox.py` with PyMuPDF. The offline Chromium run switched from the public PST to a synthetic 130-message Takeout-style MBOX. During loading the previous mailbox and statistics were hidden. Cancellation and invalid input restored the old view, and successful replacement reset selection. Quick and complete checks, scan cancellation, Spanish results, CID resolution in quoted-printable and base64 HTML, a relative filename and a blocked remote URL passed. The combined PDF had three pages with one image between the expected paragraphs on each page. The private 23.79 GB archive was not tested.

## RC14 nested Gmail labels

Run `node tests/labels.mjs`. An offline Chromium test opened an 11-message synthetic MBOX with four levels, shared leaf names, a quoted comma, a long label and a message with three overlapping labels. The direct and inclusive counts, grouping parents, collapse, Spanish control, and indentation at 390 and 1440 pixels passed. Exporting one branch produced six unique records matching the original bytes. A separate in-memory test compared the total against 168,103 synthetic label records. This did not load the private Takeout archive.

## RC15 contacts and remote image consent

- `node tests/contacts.mjs` runs offline. Two synthetic Google CSV records were edited and exported together. Checks cover UTF-8 folding to 75 octets, notes with a comma and a line break, a second phone, address, birthday, custom field, two embedded JPEGs below 96 KiB before encoding and successful reimport and display at widths 512 and 24. The test also checked Spanish, dark mode and mobile overflow. The contact editor was included in automated accessibility checks.
- `node tests/remote.mjs` intercepts HTTP(S) requests in Chromium using simulated servers. No image request occurred before consent. Exactly two eligible requests followed the click, without a referrer. One image decoded and the invalid image showed alternative text. HTTP, a literal loopback IP, explicit tiny width and unrelated active content did not generate requests. Hiding images, switching away and back, diagnostics and direct PDF export did not send further requests.
- Private mail, real third-party image hosts, third-party address book imports and native OS dialogs were not tested. Try a non-sensitive contact before importing a batch. The local round trip uses this app's own parser.

## RC16 Outlook contact extraction and layout

Run `PST_CONTACTS=/path/to/samples node tests/pst-contacts.mjs`. The optional samples are from the [Aspose.Email for Java examples](https://github.com/aspose-email/Aspose.Email-for-Java/tree/cf4567e54f7979e7296c99bcae2c6477385d7735/Examples/src/main/resources/outlook). File hashes are pinned in the test. Neither sample nor the exported records are distributed.

- SampleContacts.pst opened the address book directly. Six vCards were exported with six names and five email fields. The test checked separation from a personal entry, canceling a switch, preservation of an edit and one selected VCF.
- Outlook.pst showed one contact and 16 other items. The mail export contained 16 MBOX records. The source hashes were unchanged.
- A synthetic MAPI property test checks multiple email addresses, phone, postal address, marked PNG attachment and a larger photo routed to resizing. The PST fixtures did not establish live photo recovery or OST contact support.
- The empty dialog and populated layout were inspected using synthetic data. Contact edits remain in browser memory until the archive is replaced or tab closed.

## RC17 contact files and Outlook quick export

- Run `node tests/contact-files.mjs` in the built project. Chromium's origin-private filesystem provides real file handles in place of the native folder picker. Checked duplicate names, CSV with a photo URL, added JPEG in ZIP and folder, reopen, two successive copy-only saves with unchanged source and previous output, new contact and preservation of a combined source.
- `node tests/contact-fallback.mjs` disables direct folder access and supplies a synthetic local directory. It checks the single VCF download after editing.
- The optional PST test above also exercises Export contacts in Mail and verifies the contact count and separate MBOX contents. Tested using the two public PST samples. No private archives, macOS picker, third-party address book or live cloud import was tested.

## RC18 optional contact photos

Run `node tests/linked-photos.mjs`. Intercepted HTTPS responses simulate an allowed image and a cross-origin refusal (expected CORS error for the blocked fixture). Checks include no requests before consent or after dismissal, skipping unchecked and already pictured contacts, the outcome count, and decoding the downloaded picture from the VCF after going offline. No real photo hosts or personal files are involved.

## Privacy shortcut and network checks

Run `node tests/privacy.mjs` with the built HTML and fictional Weekend mailbox. Both file and simulated web page runs cover the shield, keyboard focus return, English and Spanish, links, message preview, search and MBOX export. Intercept HTTP requests and require none for the local file and only the initial document for the web page. This tests application requests in Chromium, not browser extensions or an external host. The separate remote image and contact tests use mock image servers to check consent.
