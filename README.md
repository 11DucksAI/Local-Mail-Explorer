<p align="center"><img src="assets/icon.png" width="88" alt=""></p>
<h1 align="center">Local Mail Explorer</h1>
<p align="center"><strong>Your mail, on your computer.</strong><br>Open a backup, find an old message and save what matters.</p>
<p align="center"><a href="https://11ducksai.github.io/Local-Mail-Explorer/"><strong>Open in your browser</strong></a> &nbsp; · &nbsp; <a href="https://github.com/11DucksAI/Local-Mail-Explorer/raw/refs/heads/main/downloads/Local-Mail-Explorer-0.4.1.zip"><strong>Download Local Mail Explorer · ZIP (1.6 MB)</strong></a> &nbsp; · &nbsp; <a href="https://github.com/11DucksAI/Local-Mail-Explorer/raw/refs/heads/main/downloads/Weekend.zip">Sample mailbox · ZIP</a> &nbsp; · &nbsp; <a href="GUIDE.md">User guide</a></p>
<p align="center">One HTML file &nbsp; · &nbsp; Works offline &nbsp; · &nbsp; English and Español &nbsp; · &nbsp; MIT</p>

![Local Mail Explorer showing the fictional Weekend mailbox, nested labels, message list and a note with a downloadable route](assets/mailbox.png)

## Try it in a minute

[Open Local Mail Explorer](https://11ducksai.github.io/Local-Mail-Explorer/) and choose **Open mail**. The website delivers the app. Your browser reads your files locally. For a copy you can open without the internet, follow these steps.

1. **[Download the app ZIP](https://github.com/11DucksAI/Local-Mail-Explorer/raw/refs/heads/main/downloads/Local-Mail-Explorer-0.4.1.zip)**. On Mac, double-click the ZIP. On Windows, right-click it and choose **Extract All**.
2. Double-click **Local-Mail-Explorer.html** in the extracted folder. It opens in your browser. Chrome or Edge is recommended for large exports. No installation, extension, account or mail server is required.
3. Choose **Open mail** and select an archive. To try fictional data, [download the sample ZIP](https://github.com/11DucksAI/Local-Mail-Explorer/raw/refs/heads/main/downloads/Weekend.zip) and unzip it first. Open **Weekend.mbox** in the app.
4. Search for **weekend by the lake**, open **Our weekend by the lake**, and save the route attachment. Try exporting the message as a PDF, then switch off Wi-Fi and open the archive again.

**¿Preferís español?** Descomprimí el ZIP y abrí **Local-Mail-Explorer.html**. Elegí **Español** arriba a la derecha. Podés leer el correo, consultar la ayuda y exportar copias sin conexión.

## Why we built it

I was helping my family back up Gmail with Google Takeout. We had the archive, but how would someone find a message a year later without importing the entire mailbox again?

After years in IT, I knew the same frustration with Outlook. Finding a single invoice in an old PST often meant installing Outlook first. I wanted to hand someone just two files they could keep together, the backup and a reader.

## What would you like to find?

| Situation | Try this |
| --- | --- |
| **Gmail is full.** | Export Mail with [Google Takeout](https://takeout.google.com/), unzip the download and open the MBOX in the Mail folder. Check older messages and attachments and keep a second backup. Then decide separately what to remove from Gmail. Exporting alone frees no online storage. [Google’s backup guide](https://support.google.com/accounts/answer/3024190) |
| **You need one email from a computer you retired.** | Open an existing Outlook PST without installing Outlook. Expand folders, search by sender or subject and recover the attachment. |
| **You want an Outlook backup you can revisit.** | Create the PST in Outlook first. Keep it intact and test it here. For another way to read the mail later, export a separate MBOX or individual EMLs. Outlook support is experimental. |
| **You’re handing a family archive to someone else.** | Put the reader beside the backup on a drive. They can browse offline and print a conversation without access to the original account. |
| **Years of newsletters are hiding important mail.** | Rank senders by space used, review matching messages, exclude unwanted copies and export a smaller MBOX. Reopen it to check the result. |
| **You’re moving an address book.** | Open Google CSV or vCards, or review contacts detected in an Outlook archive. Add photos and export one VCF or a card per person. |

## What it can do

| Area | Features |
| --- | --- |
| Read | MBOX and EML, plus experimental PST, OST and MSG. Nested folders and Gmail labels, resizable panes, light and dark themes, keyboard navigation, plain text and restricted HTML with embedded pictures. |
| Search and review | Search headers, message bodies and attachment names. Filter, sort, select ranges, analyze senders and recipients, find exact duplicate copies, review exclusions and undo changes. |
| Save mail | Clean MBOX, a single EML or a ZIP of EMLs, combined PDF, separate PDFs in ZIP, attachment ZIP, CSV inventory and printing. Choose dates, senders and subjects for filenames. |
| Manage contacts | Import vCard 3.0/4.0 and common Google CSV fields. Open VCF folders, edit fields, resize photos and embed them in exported vCard 3.0 files. Download a combined file, ZIP or individual copies. |

**Know the limits.** Outlook archives can be incomplete, especially cached OST files. The reader cannot repair archives, restore deleted mail or write PSTs. Conversions can omit fields and folder structure. Search covers attachment names, not their contents. Large PDFs use memory. Without a supported streaming save picker, batch exports are limited to 256 MiB. [See supported formats and limits](GUIDE.md#compatibility-and-limits).

## Your originals and your privacy

**Processed locally in your browser.** Select the shield in the header to read the privacy details. Your mail, attachments and contacts stay on your computer. When you visit a web page the server can log your IP address. Opening a local copy of the app works without an internet connection.

[Inspect the source](https://github.com/11DucksAI/Local-Mail-Explorer) · [Download the complete source ZIP](https://github.com/11DucksAI/Local-Mail-Explorer/archive/refs/heads/main.zip)

- **The app reads your archives locally.** No mailbox upload, sign-in, analytics or background sync. You can disconnect before opening a file.
- **Edits go into copies.** Exclusions change the proposed export. Folder saves create new contact files and number collisions. Streamed exports refuse nonempty destinations. If your browser or print dialog asks to replace an existing file, cancel and choose a new name. Keep the original and verify copies before changing anything with your provider.
- **External images start blocked.** Loading images for a message or fetching linked contact photos contacts external servers. They can see your IP address and may track the request. Embedded pictures work offline. Help and project links open external sites.
- **Keep exports private.** The optional saved search index stores unencrypted text in the browser. Skip it on shared computers or erase it from Tools. Treat unfamiliar attachments cautiously. Review PDFs before sharing and uncheck the optional project footer if you prefer.

## Explore, contribute and share

[User guide](GUIDE.md) · [Release history](CHANGELOG.md) · [Historial en español](CHANGELOG.es.md) · [Build from source](GUIDE.md#development) · [Tests](TESTING.md) · [Third-party notices](THIRD-PARTY-NOTICES.txt)

Try the sample and tell us what could work better. [Report an issue or suggest an idea](https://github.com/11DucksAI/Local-Mail-Explorer/issues/new) with the app version, browser, operating system and steps to reproduce. **Never post private messages, contact files, addresses or unredacted screenshots.**

Free for commercial and personal use under the [MIT license](LICENSE). If it helped you, a GitHub star or a link back to [11Ducks](https://11ducks.com) would mean a lot. Visible credit is a favor, not an additional license condition.

<p align="center">Created with ❤️ in Switzerland 🇨🇭 by 🐥 <a href="https://11ducks.com">11Ducks</a></p>
