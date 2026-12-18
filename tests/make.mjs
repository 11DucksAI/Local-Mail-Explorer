import fs from "node:fs";
const dir = "sample-data/";
fs.mkdirSync(dir, { recursive: true });
export const eml = (i) =>
  [
    "From: José <friend" + i + "@example.com>",
    "To: Test <reader@example.com>",
    "Cc: A <a@example.com>",
    "Date: Tue, 02 Jan 2024 00:00:00 +0000",
    "Subject: Café " + i,
    "X-Gmail-Labels: " + (i % 2 ? "Spam" : "Inbox"),
    "MIME-Version: 1.0",
    'Content-Type: multipart/mixed; boundary="section"',
    "",
    "--section",
    "Content-Type: text/html; charset=utf-8",
    "",
    "<strong>Correo número " +
      i +
      '</strong> <img src="https://example.invalid/pixel" onerror="window.bad=true"><a href="javascript:alert(1)">link</a><script>window.bad=true</script>' +
      (i === 2 ? " こんにちは" : ""),
    "--section",
    'Content-Type: text/plain; name="note.txt"',
    'Content-Disposition: attachment; filename="note.txt"',
    "Content-Transfer-Encoding: base64",
    "",
    "SG9sYQ==",
    "--section--",
    "",
  ].join("\r\n");
export const record = (i) =>
  "From a@example.com Tue Jan 02 00:00:00 +0000 2024\r\n" + eml(i);
for (let i of [1, 2, 3])
  fs.writeFileSync(dir + i + ".eml", eml(i === 3 ? 1 : i));
fs.writeFileSync(
  dir + "demo.mbox",
  Array.from({ length: 105 }, (_, i) => record(i)).join(""),
);
fs.writeFileSync(dir + "bad.pst", "!BDN");
