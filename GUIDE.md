# Local Mail Explorer · User guide

[Download and overview](README.md) · [Release history](CHANGELOG.md) · [Test coverage](TESTING.md)

## Contacts

Choose **Contacts** from the header on the home screen or while browsing mail. Create a contact or import UTF-8 Google Contacts CSV (common English headers) and VCF 3.0/4.0 files, up to 32 MiB per batch. Imported contacts start selected. Search and check the people to include, then choose **Export VCF** to save a single vCard 3.0 file containing all selected records. Edits select the changed contact automatically. Closing the panel retains the current list until the tab closes. Export before refreshing. Reopen saved files manually. There is no automatic sync.
 
- Google CSV may reference a photo by URL. Use **Embed linked photos** to request selected missing photos only after confirmation. Image hosts can log your IP and identify unique URLs. Only accessible HTTPS images with browser cross-origin permission can be embedded. Save or export to keep them. Add missing photos locally and check the photo count before export. Converting a vCard back to Google CSV elsewhere leaves the embedded pictures out.
- Use **One combined VCF** for batch imports. For separate cards choose ZIP and unpack it, or choose folder when the browser offers direct access. Bulk saves create new files and avoid name collisions.
- **Open folder** reads top-level, non-hidden VCFs up to 32 MiB each and 192 MiB total. **Save contact** or **Save a copy** saves only the current person. Saving a contact creates a new file. If a filename is already taken, the app adds a number. Ordinary browser downloads may ask where to save. Always choose a new filename. Without direct access, use downloads. Check downloads before confirming or closing.

- Edit display and structured names, email, phone, company, department, title and notes. Use **+ Add field** for additional phones and emails, postal addresses, birthdays, nicknames, websites, groups, role, time zone, coordinates or custom X-properties.
- Choose a JPEG, PNG or WebP up to 16 MiB. The embedded MIT-licensed photo module uses browser Canvas to resize it locally, preserve aspect ratio and produce a JPEG up to 512 pixels on its longest side and below 96 KiB before Base64. The full VCF is larger. Pictures are embedded using PHOTO with ENCODING=b. No photo hosting or network connection is required.
- This is a common-field conversion. Keep originals. Linked photos are never fetched automatically. Unsupported properties, some CSV columns, specialized parameter syntax and large existing pictures may be omitted or normalized. Imported embedded JPEG or PNG data is retained up to 300,000 Base64 characters. Successful import of pictures, groups and custom fields depends on the destination. Test a small batch first. VCF files contain unencrypted personal information.

### Outlook address books (experimental)

Open a PST or OST using **Open mail**. Local Mail Explorer detects reachable Outlook contact records by message class across folders. A contact-only archive opens the address book automatically. With a mixed archive, choose **Export contacts** from Mail for all detected contacts, including current edits, or **View Outlook contacts** for individual review. Outlook contacts start selected. Choose **Deselect all** to pick just a few, then **Export VCF**. The Outlook and My contacts lists have separate selections. The source file is read-only. Export your changes before switching archives.

The reader uses pstpeek property contexts and resolves store-specific named address fields. It reads available names, email addresses, phone numbers, company, title, notes, birthday, home and work addresses, websites and recognizable contact photos. Missing data, Exchange-only addresses, unsupported properties, incomplete caches and damaged records can cause gaps. Distribution lists, directory lookups and contact folders as vCard groups are outside this release. Message senders are never automatically added. Contact records are excluded from mail counts and mail exports. Mail export still processes other accessible items, which can include calendar entries. An exported MBOX cannot substitute for the original Outlook store.

Eligible JPEG, PNG and WebP contact photos are read with a 16 MiB per-image and 48 MiB total input budget. Large photos and WebP use the built-in JPEG resizer. Where detected, incomplete conversions are marked partial. Check the exported copy before relying on it.

## External email images

The reader blocks remote pictures by default. Review **Image hosts** and select **Load images for this message** only for trusted mail. This sends image requests directly from the browser, with no referrer. A host may see your IP, cookies allowed by the browser, and tracking tokens in the URL. A host may redirect or serve different content today. Hiding pictures cannot undo a request. There is no permanent allowlist. Reopening mail resets permission. The browser may cache responses.

The reader permits up to 40 eligible HTTPS image slots, skipping explicit IP literals, common local names, nonstandard ports, credentials and obvious tiny widths. These checks cannot detect all tracking. HTTP-only and expired links may leave a blank space or alternative text. The image check and direct PDF export never request remote images. Printing can include images you explicitly loaded.

## Try it

1. Open the HTML in current Chrome or Edge. Use **Open mail** or drop one MBOX, PST or OST archive, or a set of EML or MSG files of the same type. Unzip Google Takeout first.
2. Browse by folder or label. Search headers immediately. **Full text** searches all messages, including attachment names, and replaces any previous filters. File contents inside attachments are outside the search.
3. Open **Analysis** to rank senders or recipients by volume or size. Each recipient gets the full message size. Totals overlap. Outlook sizes are estimates.
4. Use **Tools → Find exact duplicate copies** to display later copies of byte-identical EML records. The first occurrence is hidden from that view. Nothing is automatically removed. Reconstructed Outlook messages can differ from the original.
5. Check messages, use Shift-click for a range, or select every filtered result. Changing a filter clears the selection. Slash focuses search. Down/Up arrows and J/K move through messages across pages. Focus the reader to scroll. Drag either vertical divider to resize desktop panes or use Left/Right on a focused divider. Double-click a divider or press Enter to reset. Press Space or X on a focused message to check or uncheck it without leaving the row. Enter opens the focused message.
6. **Export selection** and **Export results** include excluded rows within that selection or view. **Export clean MBOX** always uses all kept mail across the open archive. Confirm the count and destination. **Keep only results** replaces all previous marks. Reopen the copy, check totals and spot-check important messages and attachments. Preserve the original.

The app starts in English. Choose Español for Spanish. Theme, help, licenses and keyboard shortcuts are in the app.

## Navigating Outlook archives

During loading, the app shows the filename, size, elapsed time and current activity. Outlook folders are counted before a meaningful percentage is available. Keep the tab open. Cancel stops the operation without modifying the source.

For MBOX and EML, slash-separated Gmail labels appear as expandable yellow folders. For example, **Inbox › Family › Trips** has three levels. The app derives this view from the label text, so a literal slash can also create a level. Exact labels show their own mail by default. A grouping folder created from a path with no direct label shows all its descendants. **Include subfolders** counts a message only once in a branch even if it has several matching labels. Use **Export results** to copy the branch. Original MBOX label headers remain intact.

Use + and − to expand or collapse PST and OST folders. The folder button selects its own mail by default. **Include subfolders** changes the counts and results to cover each whole branch. Use **Export results** for that branch. **Export clean MBOX** still covers the entire archive after exclusions. **Show empty folders** reveals empty folders, including system folders. Expansion alone keeps the current selection intact.

Keep the PST as the original. MBOX is a useful secondary mail copy. A single MBOX does not reproduce the native Outlook folder hierarchy, contacts or calendar. To organize mail by folder, export each folder’s results separately with subfolders off. Verify copies before making changes to the original. For Gmail, see [Google’s email client guide](https://support.google.com/mail/answer/7126229). For an eligible Workspace account, check [Google Workspace Migration for Microsoft Outlook](https://support.google.com/a/users/answer/12288424).

## Naming and PDF layout

For combined PDFs, individual PDFs and EMLs, choose any combination of the UTC date, sender and subject. Combined PDFs use the first message in the export order and append the message count. You can override the suggested PDF name by typing a custom name. Clear it to use the checkboxes again. For ZIP exports, the example shows the first entry inside the archive. The date uses YYYY-MM-DD and may differ from the sender’s calendar date around midnight. Unavailable fields are skipped. Duplicate names within a ZIP receive numeric suffixes. Attachment ZIP folders follow the same naming choices.

The reader and PDF export stack content from common newsletter layout tables in reading order. A message that references external artwork can appear incomplete offline. Alternative text is kept when available.

PDFs use A4 pages. Each email starts on a new page. The renderer reflows content, substitutes built-in fonts and accepts a limited set of inline styles. Remote resources, scripts, custom fonts and external stylesheets stay disabled. Images may be resized or converted to a still frame. Supported photos without an inline reference are appended when images are enabled. For a text-only PDF, clear both formatting and images. For a complete original email, keep the source file.

Size estimates use the message count and source byte sizes. They can vary significantly with image compression, encoding and attachment content. Leave extra disk space. The dialog's choices last until you reload the app.

## Compatibility and limits

| Input | Scope |
| --- | --- |
| MBOX | Gmail Takeout and compatible English weekday/date separators. Raw record copies preserve the source bytes. No universal support for malformed or nonstandard boundaries. Header scanning uses a 64 KiB window. |
| EML | One or multiple individual messages. Export EML for the original message bytes. |
| PST / OST | Experimental, read-only, based on pstpeek alpha. A background worker reads slices on demand. Only reachable messages are shown. Partial OST caches, damaged or encrypted archives can miss bodies, messages, attachments or whole folders. No recovery guarantee, deleted-item recovery or repair. |
| MSG | Experimental conversion from Outlook structured storage. Up to 128 MiB per input. |
| Other | No ZIP, OLM or native PST, OST or MSG output. No write-back to the live mailbox. |

A conversion from Outlook rebuilds an Internet email. It cannot preserve all native metadata, calendar/contact semantics or Outlook-specific features. Use trusted archives, treat attachments as untrusted and keep backups. Folder labels and exclusion marks are views, not changes to the original.

- Export MBOX, CSV, a combined PDF, or a ZIP of individual PDFs, EMLs or attachments. One message can also be printed or saved directly. PDFs preserve common formatting and local images by default. You can independently turn off formatting, embedded images, headers, attachment details or the linked footer. Text outside the PDF font repertoire is rendered as images. Use EML to keep attached files.
- Preview, PDF, attachment extraction and MIME body indexing have a 64 MiB message limit. Very large Outlook attachments can require significant memory during reconstruction. Search reports skipped items. Combined PDF is built in memory and limited to 1,500 pages. Split large jobs.
- Streaming export requires a browser supporting the file save picker. The fallback uses memory and is capped at 256 MiB per batch. Select a new destination. Existing nonempty destinations are refused.
- The normal header index and cleanup marks are temporary. The optional persistent index saves normalized, unencrypted text and attachment names in IndexedDB, keyed by input names and SHA-256 of file contents. The next open scans metadata again and verifies files before reusing a saved text index. Storage scope, quota and lifetime depend on browser and location. Erase saved text from Help or Tools. Do not enable it on shared devices.
- HTML preview shows embedded JPEG, PNG, WebP and GIF images (up to 16 MiB each for CID attachments, 60 local image URLs and 24 MiB of data URLs per message). Remote images are blocked by default. Active email links, forms, external stylesheets and scripts are blocked. Formatted PDF export and Print can include inline images. PDFs and printouts include an optional linked footer by default. Clear the checkbox to omit it for this session. Mail archives and EML exports never include that footer. The theme and desktop pane widths can persist in local browser storage. Explicit help and project links leave the app.

## Development

Use Node.js 24 and npm. Run from the directory containing package.json.

```sh
npm ci --ignore-scripts
npm run build
npm test
npm run stress
```

The bundled test launcher targets Linux Chromium. See TESTING.md for platform limits and optional Outlook fixtures. Tests generate synthetic mail under sample-data. Use a disposable development directory. Only the finished HTML is needed by end users.

- src/layout.html, src/panes.js and src/app.css contain the interface and both color schemes.
- src/app.js coordinates UI, selection and file sessions.
- src/mbox.js scans message boundaries and EML metadata.
- src/archive.js handles detection, MIME decoding and restricted HTML.
- src/folders.js tracks nested Gmail labels, Outlook folder relationships and filter scope.
- src/outlook.js and src/platform.js provide worker-based Outlook access and browser adapters for a pinned parser. Revalidate internal node access whenever upgrading pstpeek.
- src/search.js manages body search, hashing, duplicate detection and the optional text cache.
- src/visuals.js provides local image handling and file icons.
- src/exports.js handles filenames, CSV, ZIP and MBOX. src/pdf.js lays out messages and writes PDF pages.
- build.mjs bundles source, worker, PNG and runtime license notices inline. See Help → Components & licenses and THIRD-PARTY-NOTICES.txt.

MIT license. Free for commercial and non-commercial use. [11Ducks](https://11ducks.com)

## Finding pictures in mail backups

Open an MBOX, EML, PST, OST or MSG and choose **Tools → Check images**. The counts come from attachment names, MIME types and HTML image sources in each checked message. A reference can point to an absent file. Counts overlap and exclude CSS backgrounds.

**Verified pictures** opens messages where this browser decoded at least one local picture in a small sample. The check samples up to 12 candidate messages across the archive and tries up to three supported images per message. It skips messages estimated above 12 MiB and caps estimated sample input at 60 MiB. These estimates may differ from the actual decoded size. Opening a group clears the current filters and selection. Use **Clear filters** to return.

The reader displays supported local picture attachments below the message if they do not already appear inline. Check images does not retrieve linked images or repair damaged attachments.

### Inline placement

The reader and formatted PDF export first look for an exact, normalized Content-ID. If that fails, they can match an unambiguous local picture filename in a CID or relative path. Some legacy Outlook VML references are also recognized. A filename match is a best effort. External links never trigger filename substitution or automatic downloads. Original archive data is unchanged.

**Verified inline** counts sampled messages with at least one decodable image in the sanitized message body. **Verified as attachment only** counts messages where the sample verified a picture outside the body. Neither figure guarantees every picture in a message was recovered or that its layout matches Outlook. If a message has no placement information, the reader shows its supported photos underneath.

### MBOX and EML checks

The reader displays local pictures automatically. No preliminary scan is required. **Tools → Check images** parses MIME parts on demand. With more than 120 messages it starts with 120 evenly spaced records. Choose **Check entire archive** for archive-wide counts. The progress bar tracks the scan and then the separate decoding sample of up to 12 messages. Oversized messages (over 64 MiB) and parsing failures are reported as skipped. Only numeric image flags are cached for this check, in memory until the archive is replaced or the tab closes. A canceled full scan can reuse completed results.

### Switching files

After confirmation, the previous mailbox is hidden while the new file opens. Canceling the load or opening an unsupported file brings back the previous mailbox and marks. A successful switch discards temporary marks and opens a fresh view.

## Publishing the browser version

GitHub Pages uses the `/docs` folder on `main`. The build copies the same standalone HTML to `docs/index.html`. Verify both files match and run the tests before publishing. Keep `docs/.nojekyll` and any configured custom domain file. Update the app ZIP link, README and checksums when releasing a new version.
