import { photoData } from "./vcard.js";
import { contacts } from "./contacts.js";
import { imageNotice } from "./remote.js";
import { showPhotos, sampleImages } from "./pictures.js";
import {
  labelNames,
  labelFolders,
  includesChildren,
  outlookFolders,
  folderSet,
  renderFolders,
} from "./folders.js";
let folderTree = null;
import { icon, decorateButton, fileIcon, mediaScope } from "./visuals.js";
const media = mediaScope();
import { panes, pathParts } from "./panes.js";
import { scan, emlMetadata, sequentialReader } from "./mbox.js";
import {
  outlookClient,
  detect,
  decorate,
  cleanHtml,
  htmlText,
  mime,
  mimePictures,
} from "./archive.js";
import {
  csv,
  mboxRecords,
  output,
  zip,
  pdfBook,
  messageName,
  safeName,
} from "./exports.js";
import { fingerprint, fullSearch, duplicates, forget } from "./search.js";
let kind = "",
  files = [],
  client,
  opening,
  skipped = 0,
  restriction = null,
  indexKey = "",
  reason = "",
  anchor = null;
const $ = (id) => document.getElementById(id),
  MB = 1048576;
let src,
  rows = [],
  hits = [],
  current,
  pg = 0,
  historyList = [],
  stop = false,
  busy = false,
  stamp = 0,
  excluded = 0,
  bytes = 0;
const size = (n) =>
  n >= MB * 1024
    ? (n / MB / 1024).toFixed(2) + " GB"
    : n >= MB
      ? (n / MB).toFixed(2) + " MB"
      : n >= 1024
        ? Math.ceil(n / 1024) + " KB"
        : n + " B";
const norm = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
let english = false;

const translations = {
  "Cambiar archivo": "Switch file",
  "Solo lectura de MBOX. Para guardar una copia limpia, abrí este archivo en Chrome o Edge de escritorio.":
    "MBOX viewing only. To save a clean copy, open this file in desktop Chrome or Edge.",
  Cancelar: "Cancel",
  MBOX: "MBOX",
  "Buscá mensajes, guardá adjuntos y creá una copia más liviana. El archivo original queda intacto.":
    "Find emails, save attachments and make a smaller copy. The original stays untouched.",
  "Abrir archivo .mbox": "Open .mbox file",
  "Descomprimí el ZIP de Google Takeout y buscá el archivo":
    "Extract the Google Takeout ZIP and look for the",
  "en la carpeta Mail. Para guardar copias grandes, abrí este HTML en Chrome o Edge.":
    "file in the Mail folder. To save large copies, open this HTML in Chrome or Edge.",
  "El primer recorrido puede tardar varios minutos. Las marcas de exclusión duran hasta que cierres la página o cambies de archivo.":
    "Scanning may take a few minutes. Exclusions last until you close the page or switch files.",
  "Buscar en encabezados": "Search headers",
  "Remitente, destinatario, asunto o etiqueta":
    "Sender, recipient, subject or label",
  Categoría: "Category",
  Todos: "All mail",
  Promociones: "Promotions",
  Papelera: "Trash",
  "Posibles boletines": "Possible newsletters",
  Excluidos: "Excluded",
  Conservados: "Kept",
  "Más de 5 MB": "Over 5 MB",
  "Remitentes por tamaño": "Senders by size",
  Orden: "Sort",
  "Más recientes": "Newest first",
  "Más antiguos": "Oldest first",
  "Mayor tamaño": "Largest first",
  "Quitar filtros": "Clear filters",
  "Página anterior": "Previous page",
  "Página siguiente": "Next page",
  "Conservar solo resultados": "Keep only results",
  "Excluir resultados": "Exclude results",
  "Restaurar resultados": "Restore results",
  Deshacer: "Undo",
  Mensajes: "Messages",
  "Exportar nuevo MBOX": "Export new MBOX",
  "Los filtros solo cambian la vista. La exportación incluye todos los mensajes conservados. Las marcas son temporales. Revisá los excluidos antes de guardar. Las categorías dependen de las etiquetas de Gmail y los boletines se detectan por el enlace de baja en el encabezado. La búsqueda no incluye el cuerpo. Se muestra texto sin imágenes externas.":
    "Filters only change the view. Export includes all kept mail. Marks are temporary. Review excluded messages before saving. Categories use Gmail labels. A list unsubscribe header suggests a newsletter. Search covers headers only. Messages appear as text without remote images.",
  Confirmar: "Confirm",
  " de ": " of ",
  " mensajes": " messages",
  "Conservar ": "Keep ",
  "Excluir ": "Exclude ",
  "Restaurar ": "Restore ",
  Excluir: "Exclude",
  Restaurar: "Restore",
  "Tu correo, en tu computadora.": "Your mail, on your computer.",
};
const edits = [];
function register(n, key) {
  let value = n[key];
  if (!value) return;
  let word = value.trim();
  if (Object.hasOwn(translations, word))
    edits.push(
      () =>
        (n[key] = english ? value.replace(word, translations[word]) : value),
    );
}
function setup() {
  let tree = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (tree.nextNode()) register(tree.currentNode, "nodeValue");
  for (let el of document.querySelectorAll("[aria-label],[placeholder]")) {
    register(el, "ariaLabel");
    register(el, "placeholder");
  }
  register(document, "title");
  $("lang").onchange = () => {
    english = $("lang").value === "en";
    document.documentElement.lang = english ? "en" : "es";
    for (let apply of edits) apply();
    help();
    for (const [id, key] of Object.entries({
      faq: "help",
      analyze: "analyze",
      tools: "tools",
      start: "folder",
      openBtn: "folder",
      undo: "undo",
    }))
      decorateButton($(id), key);
    status("");
    if (rows.length) {
      $("info").textContent = infoText();
      $("sender").options[0].text = english
        ? "Senders by size"
        : "Remitentes por tamaño";
      filter();
      if (current) read(current);
      else
        $("reader").textContent = english
          ? "Select a message to read it."
          : "Elegí un mensaje para leerlo.";
    }
  };
}
setup();
const T = (es, en) => (english ? en : es),
  N = (n) => n.toLocaleString(T("es-AR", "en-US"));
let folders,
  people,
  folder = "",
  person = "",
  role = 0,
  selected = new Set(),
  ranked = [],
  offset = 0;
$("icon").href = $("logo").src;
function setTheme(mode, remember = true) {
  document.documentElement.setAttribute("data-theme", mode);
  $("sun").setAttribute("aria-pressed", String(mode === "light"));
  $("moon").setAttribute("aria-pressed", String(mode === "dark"));
  if (remember)
    try {
      localStorage.setItem("11ducks.localMail.theme", mode);
    } catch {}
}
$("moon").onclick = () => setTheme("dark");
$("sun").onclick = () => setTheme("light");
let initialTheme = "light";
try {
  if (localStorage.getItem("11ducks.localMail.theme") === "dark")
    initialTheme = "dark";
} catch {}
setTheme(initialTheme, false);
function downloadLinks(container) {
  container.replaceChildren();
  const project = $("githubStar").href;
  for (const [title, path] of [
    [
      T("Descargar la app (ZIP)", "Download app (ZIP)"),
      "/raw/refs/heads/main/downloads/Local-Mail-Explorer-0.4.1.zip",
    ],
    [T("Ver código fuente", "View source"), ""],
    [
      T("Descargar código (ZIP)", "Download source (ZIP)"),
      "/archive/refs/heads/main.zip",
    ],
  ]) {
    const link = node(container, "a", title);
    link.href = project + path;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }
}
function help() {
  $("privacyLabel").textContent = T(
    "Procesado localmente en tu navegador",
    "Processed locally in your browser",
  );
  $("privacyInfo").title = T(
    "Cómo protegemos tus datos",
    "How your data stays private",
  );
  downloadLinks($("downloadLinks"));
  labelsUI();

  for (const [id, label] of [
    ["sun", T("Modo claro", "Light mode")],
    ["moon", T("Modo oscuro", "Dark mode")],
  ]) {
    $(id).title = label;
    $(id).setAttribute("aria-label", label);
  }
  $("starText").textContent = T(
    "Dale una estrella en GitHub",
    "Star on GitHub",
  );
  $("githubStar").title = T(
    "Abrir el repositorio de Local Mail Explorer en una pestaña nueva",
    "Open the Local Mail Explorer repository in a new tab",
  );
  $("made").textContent = T("Creado con", "Created with");
  $("swiss").textContent = T("en Suiza", "in Switzerland");
  $("by").textContent = T("por", "by");
  $("faq").textContent = T("Ayuda", "Help");

  $("guide").textContent = T(
    "¿Cómo hago una copia de Gmail?",
    "How do I back up Gmail?",
  );
  let el = $("helpBody");
  el.replaceChildren();
  $("helpTitle").textContent = T(
    "Preguntas frecuentes",
    "Frequently asked questions",
  );
  $("closeHelp").ariaLabel = T("Cerrar ayuda", "Close help");
  $("releaseTitle").textContent = T(
    "Historial de versiones",
    "Release history",
  );
  $("closeReleases").ariaLabel = T("Cerrar historial", "Close release history");
  $("buildVersion").title = T(
    "Ver historial sin conexión",
    "View offline release history",
  );
  $("buildVersion").ariaLabel =
    $("buildVersion").textContent + " · " + $("buildVersion").title;
  $("closeHelp").title = T("Cerrar", "Close");
  const group = (es, en) => node(el, "h3", T(es, en));
  let q = (es, en, a, b) => {
    let d = node(el, "details", "");
    node(d, "summary", T(es, en));
    node(d, "p", T(a, b));
    return d;
  };
  group("Primeros pasos", "Getting started");
  q(
    "¿Para qué sirve Local Mail Explorer?",
    "What is Local Mail Explorer for?",
    "Es un lector de copias de correo. Te permite consultar mensajes antiguos y recuperar adjuntos sin iniciar sesión ni configurar una cuenta. No envía ni recibe correo.",
    "Read a saved mailbox and recover attachments without signing in or setting up an account. The app works offline and does not send or receive mail.",
  );
  const why = q(
    "¿Por qué creé Local Mail Explorer?",
    "Why did I build Local Mail Explorer?",
    "Ayudé a mi familia a hacer una copia de Gmail con Google Takeout. Ya teníamos los archivos, pero ¿cómo iban a encontrar un correo viejo sin volver a importar años de mensajes a su bandeja de entrada?",
    "I helped my family back up Gmail with Google Takeout. We had the files, but how would they find an old email without importing years of mail back into their inbox?",
  );
  why.id = "originStory";
  node(
    why,
    "p",
    T(
      "En mis años de trabajo en informática me pasó algo parecido con los archivos PST. Para recuperar una factura o un adjunto, solía instalar Outlook. Quería poder entregar dos archivos, la copia y un lector que se abriera en el navegador.",
      "In my years working in IT, I ran into the same problem with PST files. I’d often install Outlook just to retrieve an invoice or an attachment. I wanted to hand someone two files, the backup and a reader they could open in a browser.",
    ),
  );
  node(
    why,
    "p",
    T(
      "Podés guardar el archivo completo sin conexión y crear una copia más liviana para consultar. Eso no modifica el original ni libera espacio en tu cuenta. Antes de hacer cambios con tu proveedor, comprobá que la copia incluya los mensajes y adjuntos importantes.",
      "You can keep the full archive offline and make a smaller copy for everyday searches. That leaves the original and your online storage unchanged. Before making changes with your provider, check that the backup contains your important messages and attachments.",
    ),
  );
  q(
    "¿Qué archivos puedo abrir?",
    "Which files can I open?",
    "Abrí un archivo MBOX, PST u OST por vez, o varios mensajes EML o MSG del mismo tipo. Descomprimí los ZIP primero. La lectura de Outlook es experimental y puede ser parcial, sobre todo si el OST no contiene todos los mensajes.",
    "Open one MBOX, PST or OST archive at a time, or select several EML files or several MSG files together. Unzip downloads first. Outlook support is experimental. An OST may contain only the messages cached on that computer.",
  );
  q(
    "¿Cómo empiezo?",
    "How do I get started?",
    "Abrí el HTML en tu navegador. Elegí Abrir correo o arrastrá tu copia a la ventana. Esperá a que se complete el análisis, elegí una carpeta y hacé clic en un mensaje para leerlo.",
    "Open this HTML file in your browser. Choose Open mail or drag your archive into the window. Once scanning finishes, pick a folder and click a message to read it.",
  );
  q(
    "¿Qué puedo hacer con mis mensajes?",
    "What can I do with my messages?",
    "Buscá por persona o asunto, filtrá por carpeta, descargá adjuntos y marcá mensajes para exportarlos juntos. En Análisis podés ver qué remitentes ocupan más espacio.",
    "Search by person or subject, filter by folder, download attachments and select messages to export together. Open Analysis to see which senders account for the most storage.",
  );
  q(
    "¿Necesito instalar algo? ¿Qué navegador conviene?",
    "Do I need to install anything? Which browser should I use?",
    "Solo necesitás un navegador moderno. Para exportaciones grandes recomendamos Chrome o Edge de escritorio. Si el navegador no permite escribir directamente en disco, las descargas por lotes se limitan a 256 MiB.",
    "All you need is a modern browser. Use desktop Chrome or Edge for large exports. When direct disk writing is unavailable, batch downloads are limited to 256 MiB.",
  );
  const privacyFAQ = q(
    "¿Qué pasa con mis datos?",
    "What happens to my data?",
    "Tu navegador procesa los correos, adjuntos y contactos en tu computadora. La app no sube tus archivos a ningún servidor. No requiere cuenta ni instalación y no recopila estadísticas de uso.",
    "Your browser processes mail, attachments and contacts on your computer. The app never uploads your files. No account, installation or analytics.",
  );
  privacyFAQ.id = "privacyFAQ";
  for (const [es, en] of [
    [
      "Si abrís la app en la web, el servidor entrega la página y puede registrar tu dirección IP. Los enlaces externos, como los de GitHub, abren otros sitios.",
      "If you open the app on the web, the server delivers the page and may log your IP address. External links such as GitHub open other sites.",
    ],
    [
      "Las imágenes externas están bloqueadas hasta que decidas cargarlas. Al pedir imágenes de un correo o fotos de contactos desde enlaces, esos sitios reciben la solicitud y pueden registrar tu dirección IP.",
      "External images stay blocked until you request them. Loading email images or fetching linked contact photos sends requests to those sites, which may log your IP address.",
    ],
    [
      "El índice de búsqueda opcional guarda texto sin cifrar en el navegador. Podés borrarlo desde Herramientas. Al exportar, elegí un nombre nuevo para conservar tus originales.",
      "The optional saved search index stores unencrypted text in this browser. Remove it in Tools. Choose a new filename when exporting to preserve your originals.",
    ],
    [
      "Para usar la app sin conexión, descargá el ZIP de la app, descomprimilo y abrí Local-Mail-Explorer.html. También podés revisar o descargar el código completo en GitHub.",
      "To use the app without an internet connection, download the app ZIP, unzip it and open Local-Mail-Explorer.html. You can also inspect or download the complete source on GitHub.",
    ],
  ])
    node(privacyFAQ, "p", T(es, en));
  const links = node(privacyFAQ, "div", "");
  links.className = "downloadLinks";
  downloadLinks(links);

  let d = q(
    "¿Cómo descargo mis correos de Gmail?",
    "How do I download Gmail?",
    "En Google Takeout, desmarcá todo y elegí solo Correo. Revisá las etiquetas incluidas, seguí al próximo paso y elegí una exportación única en ZIP. Creá la exportación. Cuando esté lista, descargá todas las partes, descomprimilas y buscá los archivos .mbox en Takeout/Mail. Abrilos de a uno.",
    "In Google Takeout, deselect all products and select only Mail. Check the included labels, continue and choose a one-time ZIP export. Create the export. When ready, download all parts, unzip them and look for .mbox files under Takeout/Mail. Open one at a time.",
  );
  d.id = "takeoutGuide";
  for (let [title, url] of [
    ["Google Takeout", "https://takeout.google.com/"],
    [
      T("Guía oficial de Google", "Official Google guide"),
      "https://support.google.com/accounts/answer/3024190?hl=" + T("es", "en"),
    ],
  ]) {
    let a = node(d, "a", title + " ↗");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  }
  q(
    "¿Qué es MBOX?",
    "What is MBOX?",
    "Un archivo con muchos mensajes y sus adjuntos. El lector está pensado para Gmail y acepta otros MBOX con separadores de fecha compatibles. Descomprimí el ZIP primero. Verificá el recuento antes de exportar.",
    "A single file containing many messages and attachments. Designed for Gmail, this reader also accepts other MBOX files with compatible date separators. Unzip first. Check counts before exporting.",
  );

  group("Lectura y búsqueda", "Reading and searching");
  q(
    "¿Cómo busco dentro de los mensajes?",
    "How do I search inside messages?",
    "La búsqueda rápida revisa remitentes, destinatarios, asuntos y etiquetas. Elegí Texto completo para buscar también en el cuerpo y los nombres de los adjuntos. No se busca en el contenido de los adjuntos.",
    "Quick search checks senders, recipients, subjects and labels. Choose Full text to search message bodies and attachment names across the archive. The contents of attachments are not searched.",
  );
  q(
    "¿Puedo abrir una libreta de contactos?",
    "Can I open an address book?",
    "Elegí Contactos arriba para importar un CSV de Google o un VCF 3.0/4.0. Editá los campos comunes y agregá fotos. Exportá los seleccionados juntos en un VCF 3.0 con fotos incorporadas. Conservá los originales. Los cambios duran hasta que cierres la pestaña. Abrí un PST u OST desde Abrir correo. Elegí Exportar contactos para guardar todos los detectados o Ver contactos de Outlook para editar y seleccionar algunos. Si solo hay contactos, se abre la agenda directamente. La extracción es experimental y pueden faltar grupos, campos o fotos. Exportá antes de cambiar de archivo.",
    "Choose Contacts in the header to import a Google CSV or vCard 3.0/4.0 file. Edit common fields and add pictures. Export selected contacts together in a vCard 3.0 file with embedded photos. Keep the originals. Edits last until this tab closes. Open a PST or OST with Open mail to find Outlook contacts automatically. Choose Export contacts for all detected contacts or View Outlook contacts to edit and select individuals. Contact-only archives open here directly. Extraction is experimental. Groups and some fields or photos may be missing. Export before switching archives.",
  );
  q(
    "¿Cómo guardo contactos y fotos?",
    "How do I save contacts and their photos?",
    "Abrí una carpeta de archivos VCF para trabajar con sus contactos. Se guarda un VCF nuevo. Si el nombre ya existe, se agrega un número. Elegí siempre un nombre nuevo al descargar. Para exportar, elegí un VCF combinado, una carpeta con archivos individuales o un ZIP. Cada VCF incluye la foto en Base64. El CSV de Google no incluye las fotos. Podés usar Incluir fotos de enlaces antes de exportar. Los sitios pueden registrar o bloquear las solicitudes. Probá una ficha en la aplicación de destino. Si el navegador no permite escribir en carpetas, descargá el ZIP y descomprimilo.",
    "Open a folder of VCF files to edit its contacts. Saving creates a new VCF. If a name is taken, the app adds a number. Always choose a new name in browser download dialogs. Export selected contacts in one VCF, separate files in a folder, or a ZIP. Each photo is embedded as Base64 in its own vCard. Google CSV doesn’t carry the photos themselves. Use Embed linked photos to try fetching selected photos before export. Hosts may track requests or block downloads. Test one card in your destination app. If folder writing is unavailable, download and unpack the ZIP.",
  );
  q(
    "¿Cómo exploro las etiquetas de Gmail?",
    "How do I browse nested Gmail labels?",
    "Las etiquetas con barras se muestran como carpetas. Usá + y − para abrir y cerrar cada nivel. Elegí una etiqueta para ver su correo directo o activá Incluir subcarpetas para ver toda la rama. Cada mensaje cuenta una sola vez. Las carpetas sin etiqueta propia siempre agrupan a sus subcarpetas. Se conservan las etiquetas originales.",
    "Slashes in a label create folder levels. Use + and − to open and close each level. Choose a label for its direct mail or turn on Include subfolders for the whole branch. Each message counts once. A parent with no label of its own always groups its children. The original labels are preserved.",
  );
  q(
    "¿Cómo veo las subcarpetas de Outlook?",
    "How do I browse Outlook subfolders?",
    "En un PST u OST, usá + y − para abrir o cerrar cada rama. Elegí el nombre para ver el correo de esa carpeta. Activá Incluir subcarpetas para buscar o exportar toda la rama. Una carpeta con 0 mensajes puede tener subcarpetas con correo. Mostrar carpetas vacías también revela carpetas del sistema.",
    "In a PST or OST, use + and − to open and close branches. Choose a folder name to see its own messages. Turn on Include subfolders to count, search or export the whole branch. A folder with 0 messages can still have mail in its children. Show empty folders also reveals empty system folders.",
  );
  q(
    "¿Cómo cambio el ancho de las columnas?",
    "How do I resize the columns?",
    "En la vista de escritorio, arrastrá el separador entre paneles. También podés seleccionarlo con Tab y usar las flechas izquierda y derecha. Hacé doble clic para restablecer el ancho.",
    "On desktop, drag the divider between panes or focus it with Tab and press the left or right arrow. Double-click a divider to reset the layout.",
  );
  q(
    "¿Por qué faltan algunas imágenes?",
    "Why are some images missing?",
    "Las imágenes aparecen donde las indica el mensaje. Si falta el identificador, buscamos un nombre de archivo único. Las fotos sin referencia aparecen al final. Abrí Herramientas → Diagnóstico de imágenes para verificar una muestra local. Para un MBOX grande, elegí Analizar todo el archivo para obtener los totales. Se muestran imágenes PNG, JPEG, GIF y WebP incluidas en el correo. Las imágenes externas se bloquean de forma predeterminada. Cargar imágenes de este mensaje contacta sitios HTTPS externos y puede revelar tu IP, cookies y cuándo leíste el correo. Los enlaces antiguos pueden fallar. El permiso se reinicia al volver a abrir el mensaje. La impresión puede incluir imágenes visibles. La exportación directa a PDF solo usa imágenes locales. Algunos boletines guardan las imágenes en un servidor externo y la copia solo contiene enlaces. Probá Solo texto para simplificar la vista. Activá las imágenes en las opciones de PDF para incluir las imágenes locales.",
    "Pictures appear where the message references them. If a unique filename matches a local reference, we can use it when the image ID is missing. Unmatched photos appear below the message. Use Tools → Check images to test a local sample. For large MBOX files, choose Check entire archive for full counts. Local PNG, JPEG, GIF and WebP images can appear inline. External images are blocked by default. Load images for this message contacts external HTTPS sites and can reveal your IP, browser cookies and when you read this email. Old links may fail. Reopening the message resets permission. Print can include visible pictures. Direct PDF export uses local images only. Some newsletters store their artwork only on an external server. A backup may contain just a link. Try Plain text for a simpler view. Enable embedded images in PDF options to include local images in the export.",
  );

  q(
    "Atajos",
    "Keyboard shortcuts",
    "/ Buscar · ↑ ↓ (K/J) Anterior o siguiente · Espacio o X para marcar · Mayús + clic Seleccionar intervalo · Esc Cerrar diálogo",
    "/ Search · ↑ ↓ (K/J) Previous or next · Space or X to select or deselect · Shift + click a checkbox for a range · Esc Close dialog",
  );

  group("Copias y exportación", "Copies and exports");
  q(
    "¿Cómo se nombran los archivos?",
    "How are files named?",
    "Elegí fecha UTC (AAAA-MM-DD), remitente o asunto en cualquier combinación. En un PDF combinado se usa el primer mensaje y la cantidad de mensajes. Podés escribir otro nombre para el conjunto. En el ZIP los nombres repetidos llevan un número. La configuración dura hasta recargar la página.",
    "Choose any combination of UTC date (YYYY-MM-DD), sender and subject. Combined PDFs use the first message and the message count. You can enter your own name for the whole document. Duplicate names in a ZIP get numbered. Your choices last until you reload the page.",
  );
  q(
    "¿El PDF se verá igual que el correo?",
    "Will the PDF look exactly like my email?",
    "El PDF adapta el contenido al papel y conserva estilos comunes e imágenes locales compatibles. Los diseños complejos, las fuentes y las animaciones pueden cambiar. Para guardar el mensaje completo elegí EML.",
    "PDFs reflow to fit paper. They keep common formatting and supported local images. Complex layouts, fonts and animations can change. Use EML to keep the complete message.",
  );
  const advice = q(
    "¿Qué formato conviene para guardar un PST?",
    "Which format should I use for a PST backup?",
    "Conservá el PST original. Para consultar el correo sin conexión, podés abrirlo directamente. Si querés una copia portátil de muchos mensajes y adjuntos, exportá a MBOX. La lectura de Outlook es experimental. Los contactos, el calendario, las propiedades de Outlook y el árbol de carpetas no se conservan íntegramente.",
    "Keep the original PST. You can open it directly for offline searches. For a portable copy of many emails and their attachments, export to MBOX. Outlook reading is experimental. The conversion cannot preserve the full folder tree, contacts, calendar or all Outlook properties.",
  );
  node(
    advice,
    "p",
    T(
      "Para conservar las carpetas por separado, desactivá Incluir subcarpetas y exportá los resultados de cada carpeta a un MBOX distinto. Para un mensaje individual usá EML. El PDF sirve para leer o imprimir. Volvé a abrir la copia, compará los recuentos y revisá mensajes y adjuntos importantes.",
      "For a separate MBOX per folder, turn off Include subfolders and export each folder’s results separately. Choose EML for individual messages or PDF for reading and printing. Reopen the copy, compare counts and check important messages and attachments.",
    ),
  );
  const gmail = q(
    "¿Cómo paso los correos a Gmail?",
    "How can I move the messages to Gmail?",
    "Esta aplicación no sube correo. Para una cuenta personal, abrí el MBOX con un cliente compatible, conectá la cuenta de Gmail y copiá primero unos pocos mensajes a una carpeta sincronizada. Comprobá en Gmail que llegaron con sus adjuntos y que tenés espacio suficiente antes de copiar más.",
    "Local Mail Explorer does not upload mail. For a personal account, open the MBOX in a compatible mail client, connect Gmail and copy a few messages into a synced folder. Check the messages and attachments in Gmail and confirm available storage before copying more.",
  );
  node(
    gmail,
    "p",
    T(
      "Para Google Workspace, consultá con tu administrador si podés migrar el PST directamente con Google Workspace Migration for Microsoft Outlook (GWMMO) en Windows. En ese caso no necesitás convertirlo a MBOX.",
      "For Google Workspace, ask your administrator about migrating the PST directly with Google Workspace Migration for Microsoft Outlook (GWMMO) on Windows. That route skips the MBOX conversion.",
    ),
  );
  for (const [label, url] of [
    [
      T("Conectar Gmail", "Connect Gmail"),
      "https://support.google.com/mail/answer/7126229",
    ],
    [
      T("Migrar a Workspace", "Workspace migration"),
      "https://support.google.com/a/users/answer/12288424",
    ],
  ]) {
    const link = node(gmail, "a", label + " ↗");
    link.href = url + "?hl=" + T("es", "en");
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }
  q(
    "¿Puedo convertir un PST a MBOX?",
    "Can I convert a PST to MBOX?",
    "Sí. Abrí el PST y exportá una copia MBOX. Verificá el recuento, los mensajes y los adjuntos antes de confiar en la copia. Algunos datos de Outlook pueden perderse. La aplicación no crea archivos PST, OST ni MSG.",
    "Yes. Open the PST and export a new MBOX. Check counts, messages and attachments before relying on the copy. Outlook properties can be lost. This app cannot create PST, OST or MSG files.",
  );
  q(
    "¿Qué formato de exportación elijo?",
    "Which export format should I choose?",
    "Usá EML para mensajes con adjuntos, MBOX para el buzón, CSV para un inventario o ZIP para varios archivos. Podés crear un PDF combinado o varios individuales. Elegí formato, imágenes, encabezados y datos de adjuntos. Desmarcá la casilla del pie si querés quitar el crédito.",
    "Use EML for messages with attachments, MBOX for a mailbox, CSV for an inventory or ZIP for separate files. Export one combined PDF or separate PDFs. Choose formatting, images, headers and attachment details. Uncheck the footer option to remove the credit.",
  );
  q(
    "¿Por qué no se abre algún mensaje?",
    "Why won’t a message open?",
    "La vista previa y la extracción de adjuntos tienen un límite de 64 MiB por mensaje. Intentá exportarlo a EML. Si el archivo está dañado o incompleto, algunos mensajes pueden faltar.",
    "Preview and attachment extraction have a 64 MiB limit per message. Try exporting that message to EML. Damaged or incomplete archives may have missing content.",
  );
  q(
    "¿Cómo libero espacio?",
    "How do I reduce the size?",
    "Abrí Análisis, elegí un remitente y revisá los mensajes. Marcá los que quieras excluir. Exportá un MBOX nuevo en Chrome o Edge de escritorio. Verificá la copia. El original sigue ocupando espacio y las marcas se pierden al cerrar.",
    "Open Analysis, choose a sender and review the messages. Check the ones to exclude. Export a new MBOX in desktop Chrome or Edge and verify it. The original still uses space. Marks expire when you close the page.",
  );

  q(
    "¿Qué mensajes se incluyen en mi copia?",
    "Which messages are included in my copy?",
    "Marcá mensajes o filtrá y exportá resultados. El MBOX limpio omite excluidos. Selección y resultados incluyen los excluidos visibles. Cada mensaje comienza en una página nueva. Para conservar adjuntos usá EML.",
    "Check messages or filter and export results. The clean MBOX omits exclusions. Selection and results include visible excluded messages. Each message starts on a new PDF page. Use EML for attachments. Outlook exports reconstruct email and can omit native properties.",
  );

  group("Privacidad y licencia", "Privacy and license");
  q(
    "¿Qué se guarda?",
    "What is stored?",
    "Las marcas son temporales. Se recuerda el tema. El índice opcional guarda el texto de los mensajes sin cifrar en el navegador. Borrá los índices desde Herramientas.",
    "Marks are temporary. The theme is remembered. The optional index stores readable body text in browser storage. Clear all saved indexes in Tools. Header search is automatic. Full text searches the whole archive, including attachment names, without reading inside attachments.",
  );

  q(
    "¿Puedo usar Local Mail Explorer en mi empresa?",
    "Can I use Local Mail Explorer for work?",
    "Sí. Cualquier persona u organización puede usar Local Mail Explorer gratis, tanto con fines comerciales como no comerciales.",
    "Yes. Anyone can use Local Mail Explorer free of charge for commercial and non-commercial purposes.",
  );

  helpExtras(el, q);
  $("analyze").textContent = T("Análisis", "Analysis");
  $("checkPage").textContent = T("Marcar página", "Select page");
  $("uncheck").textContent = T("Desmarcar", "Deselect");
  $("applySelection").textContent = T("Excluir selección", "Exclude selected");
  $("recover").textContent = T("Restaurar selección", "Restore selected");
}
const helpDialog = $("help");
for (const [dialog, close] of [
  [helpDialog, $("closeHelp")],
  [$("releases"), $("closeReleases")],
]) {
  close.onclick = () => dialog.close();
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (
      event.clientX < r.left ||
      event.clientX > r.right ||
      event.clientY < r.top ||
      event.clientY > r.bottom
    )
      dialog.close();
  });
}
$("buildVersion").onclick = () => {
  const body = $("releaseBody"),
    history = RELEASES[english ? "en" : "es"];
  body.replaceChildren();
  node(body, "p", history.note);
  for (const [i, item] of history.items.entries()) {
    const entry = node(body, "details", "");
    const head = node(entry, "summary", "");
    node(head, "span", "v" + item.version);
    head.append(" " + item.title);
    if (i === 0) {
      node(head, "small", T("Tu versión", "Your version"));
      entry.open = true;
    }
    const list = node(entry, "ul", "");
    for (const change of item.changes) node(list, "li", change);
  }
  $("releases").showModal();
  body.scrollTop = 0;
};
$("privacyInfo").onclick =
  $("faq").onclick =
  $("guide").onclick =
    (event) => {
      for (const item of helpDialog.querySelectorAll("details[open]"))
        item.open = false;
      const guide = event.currentTarget !== $("faq");
      const target = guide
        ? event.currentTarget === $("privacyInfo")
          ? $("privacyFAQ")
          : $("takeoutGuide")
        : $("helpBody").querySelector("details");
      target.open = true;
      helpDialog.showModal();
      $("helpBody").scrollTop = guide ? target.offsetTop : 0;
      if (guide) target.querySelector("summary").focus({ preventScroll: true });
    };
function indexMail() {
  folders = new Map();
  people = [new Map(), new Map()];
  folder = person = "";
  for (let r of rows) {
    r.tags = r.ref ? [r.labels.trim()].filter(Boolean) : labelNames(r.labels);
    for (let k of r.tags) folders.set(k, (folders.get(k) || 0) + 1);
    r.targets = [
      ...new Set(
        (r.to + " " + r.cc).toLowerCase().match(/[^\s,;<>"@]+@[^\s,;<>"@]+/g) ||
          [],
      ),
    ];
    for (let i of [0, 1])
      for (let k of i ? r.targets : [r.addr]) {
        let m = people[i],
          v = m.get(k) || { k, n: 0, b: 0 };
        v.n++;
        v.b += r.len;
        m.set(k, v);
      }
  }
}
function outlookPath(label) {
  return ["pst", "ost"].includes(kind) && label
    ? pathParts(label).join(" / ") || T("Raíz", "Root")
    : label;
}
const mailboxIcons = {
  folder:
    '<path d="M2 7V5.8A1.8 1.8 0 0 1 3.8 4h5L11 6h9.2A1.8 1.8 0 0 1 22 7.8V18H2Z" fill="#efa722" stroke="#bb770a"/><path d="M2 9.5Q2 8 3.5 8h17Q22 8 22 9.5V18q0 2-2 2H4q-2 0-2-2Z" fill="#ffcf49" stroke="#c48914"/><path d="M4 9.4h16" stroke="#ffea9a"/>',
  inbox:
    '<path d="M3 13 6 5h12l3 8v6H3zM3 13h5l2 3h4l2-3h5" stroke-width="1.8" stroke="currentColor" fill="none" stroke-linejoin="round"/>',
  excluded:
    '<circle cx="12" cy="12" r="9" stroke-width="1.8" stroke="currentColor" fill="none"/><path d="M8 12h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
};
function sidebar() {
  let nav = $("folders");
  const scroll = nav.scrollTop;
  nav.replaceChildren();
  nav.classList.toggle("hasTree", !!folderTree);
  function item(k, s, n, fn, active, icon = "folder", parent = nav) {
    let b = node(parent, "button", "", fn);
    const symbol = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "svg",
    );
    symbol.setAttribute("viewBox", "0 0 24 24");
    symbol.setAttribute("aria-hidden", "true");
    symbol.setAttribute("class", "mailicon " + icon);
    symbol.innerHTML = mailboxIcons[icon];
    b.append(symbol);
    const path = outlookPath(s),
      parts = path.split(" / ");
    const nested = !folderTree && k && ["pst", "ost"].includes(kind);
    const caption = node(b, "span", nested ? parts.pop() : s);
    if (nested && parts.length)
      node(caption, "small", parts.join(" › ")).className = "parents";
    b.setAttribute("aria-current", active ? "true" : "false");
    node(b, "small", N(n));
    b.className = active ? "active" : "";
    b.title = path;
    return b;
  }
  node(nav, "strong", T("Buzones", "Mailboxes"));
  item(
    "",
    T("Todo el correo", "All mail"),
    rows.length,
    reset,
    !folder && !person && !$("group").selectedIndex,
    "inbox",
  );
  item(
    "",
    T("Excluidos", "Excluded"),
    excluded,
    () => {
      restriction = null;
      folder = person = "";
      $("q").value = "";
      $("group").selectedIndex = 5;
      filter();
    },
    $("group").selectedIndex === 5,
    "excluded",
  );
  node(
    nav,
    "strong",
    ["pst", "ost"].includes(kind)
      ? T("Carpetas", "Folders")
      : T("Etiquetas", "Labels"),
  );
  function pick(k) {
    restriction = null;
    folder = k;
    person = "";
    $("q").value = "";
    $("group").selectedIndex = 0;
    $("sender").value = "";
    filter();
  }
  if (folderTree) renderFolders(nav, folderTree, folder, pick, filter, item, T);
  else
    for (const [k, n] of [...folders].sort((a, b) => b[1] - a[1]))
      item(k, k, n, () => pick(k), folder === k);
  nav.scrollTop = scroll;
  $("scope").textContent = [
    folderTree && folder
      ? folderTree.nodes.get(folder).path +
        (includesChildren(folderTree, folder)
          ? T(" + subcarpetas", " + subfolders")
          : "")
      : outlookPath(folder),
    person,
    restriction ? reason : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
function report() {
  let el = $("report");
  el.replaceChildren();
  node(el, "h2", T("Uso de espacio", "Storage analysis"));
  node(
    el,
    "p",
    T(
      "Archivo completo. Un mensaje con varios destinatarios cuenta para cada uno. Elegí una fila para revisar los correos.",
      "Entire archive. Messages with several recipients count for each. Choose a row to review mail.",
    ),
  );
  let bar = node(el, "div", "");
  bar.className = "bar";
  let type = node(bar, "select", ""),
    order = node(bar, "select", ""),
    find = node(bar, "input", "");
  type.setAttribute("aria-label", T("Agrupar por", "Group by"));
  order.setAttribute("aria-label", T("Orden", "Order"));
  find.placeholder = T("Buscar dirección", "Find address");
  type.add(new Option(T("Remitentes", "Senders")));
  type.add(new Option(T("Destinatarios y CC", "Recipients and CC")));
  order.add(new Option(T("Por espacio", "By size")));
  order.add(new Option(T("Por cantidad", "By count")));
  let table = node(el, "div", "");
  table.id = "ranks";
  function show() {
    table.replaceChildren();
    for (let v of ranked.slice(offset, offset + 50)) {
      let b = node(table, "button", "", () => {
        restriction = null;
        role = type.selectedIndex;
        person = v.k;
        folder = "";
        $("analysis").close();
        $("q").value = "";
        $("group").selectedIndex = 0;
        filter();
      });
      node(b, "span", v.k);
      node(b, "small", N(v.n) + T(" correos", " messages"));
      node(b, "b", size(v.b));
    }
    if (!ranked.length) node(table, "p", T("Sin coincidencias", "No matches"));
    back.disabled = !offset;
    more.disabled = offset + 50 >= ranked.length;
    table.scrollTop = 0;
  }
  let back = node(el, "button", "‹", () => {
      offset -= 50;
      show();
    }),
    more = node(el, "button", "›", () => {
      offset += 50;
      show();
    });
  function update() {
    offset = 0;
    let key = order.selectedIndex ? "n" : "b",
      term = find.value.toLowerCase();
    ranked = [...people[type.selectedIndex].values()]
      .filter((v) => v.k.includes(term))
      .sort((a, b) => b[key] - a[key]);
    show();
  }
  type.onchange = order.onchange = find.oninput = update;
  update();
  $("analysis").showModal();
}
$("analyze").onclick = report;
function selection() {
  $("bulk").hidden = !!selected.size || !hits.length;
  $("bulk").open = false;
  $("checkAll").disabled = $("checkPage").disabled = !hits.length;
  $("export").textContent = selected.size
    ? T("Exportar selección", "Export selection")
    : T("Exportar resultados", "Export results");
  decorateButton($("export"), "export");
  $("sel").textContent = selected.size
    ? N(selected.size) +
      T(" marcados", " selected") +
      " · " +
      size([...selected].reduce((s, r) => s + r.len, 0))
    : "";
  for (let k of ["applySelection", "recover", "uncheck"])
    $(k).hidden = !selected.size;
  for (let k of ["only", "remove", "restore"]) $(k).hidden = !!selected.size;
  $("applySelection").disabled = $("recover").disabled = false;
}
$("checkPage").onclick = () => {
  for (let r of hits.slice(pg * 80, pg * 80 + 80)) selected.add(r);
  draw();
};
$("uncheck").onclick = () => {
  selected.clear();
  draw();
};
$("applySelection").onclick = () => mark([...selected], true);
$("recover").onclick = () => mark([...selected], false);
function status(s) {
  $("status").textContent = s;
}
function lock(v) {
  if (v && timer) filterPending();
  clearTimeout(timer);
  $("lang").disabled = v;
  busy = v;
  stop = false;
  $("activity").classList.toggle("busy", v);
  $("progress").hidden = $("pct").hidden = $("cancel").hidden = !v;
  $("app").inert = v;
  $("contacts").disabled = v;
  $("openBtn").disabled = v;
  $("welcome").hidden = v || !!rows.length;
  progress(0);
}
function check() {
  if (stop)
    throw new Error(english ? "Operation canceled." : "Operación cancelada.");
}
function reset() {
  restriction = null;
  reason = "";
  folder = person = "";
  $("q").value = "";
  for (let id of ["group", "sender", "sort"]) $(id).selectedIndex = 0;
  filter();
}
function filter() {
  clearTimeout(timer);
  $("checkPage").disabled = false;
  let g = $("group").selectedIndex,
    a = $("sender").value,
    t = norm($("q").value.trim()).split(/\s+/),
    s = $("sort").selectedIndex;
  anchor = null;
  selected.clear();
  const branch = folderSet(folderTree, folder);
  hits = rows.filter(
    (r) =>
      (!restriction || restriction.has(r)) &&
      (!folder ||
        (branch
          ? folderTree.labels
            ? r.tags.some((tag) => branch.has(tag))
            : branch.has(r.ref.folderId)
          : r.tags.includes(folder))) &&
      (!person || (role ? r.targets.includes(person) : r.addr === person)) &&
      (!a || r.addr === a) &&
      t.every((x) => r.key.includes(x)) &&
      (!g ||
        [
          false,
          /\bspam\b/i.test(r.labels),
          /promotions|promociones/i.test(r.labels),
          /trash|papelera/i.test(r.labels),
          r.news,
          r.out,
          !r.out,
          r.len > 5 * MB,
        ][g]),
  );
  hits.sort((a, b) =>
    s === 2 ? b.len - a.len : s === 1 ? a.time - b.time : b.time - a.time,
  );
  pg = 0;
  excluded = bytes = 0;
  for (let r of rows)
    if (r.out) {
      excluded++;
      bytes += r.len;
    }
  $("stats").textContent =
    (english ? "Keep " : "Conservar ") +
    (rows.length - excluded) +
    " · " +
    size(sumSize - bytes) +
    (english ? "   /   Exclude " : "   |   Excluir ") +
    excluded +
    (english ? " · Savings " : " · Ahorro ") +
    size(bytes) +
    " (" +
    ((100 * bytes) / sumSize).toFixed(1) +
    " %)";
  $("save").textContent = T("Exportar MBOX limpio", "Export clean MBOX");
  decorateButton($("save"), "archive");
  $("export").disabled = !hits.length;
  $("save").disabled = excluded === rows.length;
  $("undo").hidden = $("undo").disabled = !historyList.length;
  $("only").disabled = !hits.length || hits.length === rows.length;
  $("remove").disabled = !hits.some((r) => !r.out);
  $("restore").disabled = !hits.some((r) => r.out);
  if (current && !hits.includes(current)) {
    media.clear();
    current = null;
    stamp++;
    $("reader").textContent = english
      ? "Select a message to read it."
      : "Elegí un mensaje para leerlo.";
  }
  sidebar();
  draw();
  $("list").scrollTop = 0;
}
function node(parent, tag, s, fn) {
  let e = document.createElement(tag);
  e.textContent = s;
  if (fn) e.onclick = fn;
  parent.append(e);
  return e;
}
function draw() {
  selection();
  let l = $("list");
  l.replaceChildren();
  $("count").textContent =
    hits.length +
    (hits.length === 1
      ? T(" resultado · ", " result · ")
      : T(" resultados · ", " results · ")) +
    size(hits.reduce((n, r) => n + r.len, 0));
  $("page").textContent = hits.length
    ? pg + 1 + " / " + Math.ceil(hits.length / 80)
    : "0";
  $("prev").disabled = !pg;
  $("next").disabled = (pg + 1) * 80 >= hits.length;
  if (!hits.length)
    node(
      l,
      "p",
      folderTree &&
        folder &&
        !includesChildren(folderTree, folder) &&
        !folderTree.nodes.get(folder).direct &&
        folderTree.nodes.get(folder).total
        ? T(
            "Los mensajes están en las subcarpetas. Elegí una o activá Incluir subcarpetas.",
            "Mail is in the subfolders. Choose one or turn on Include subfolders.",
          )
        : english
          ? "No matches. Try other filters."
          : "Sin coincidencias. Probá con otros filtros.",
    );
  for (let r of hits.slice(pg * 80, pg * 80 + 80)) {
    let row = node(l, "div", "");
    row.className = "row";
    let c = node(row, "input", "");
    c.type = "checkbox";
    c.checked = selected.has(r);
    c.setAttribute("aria-label", T("Marcar ", "Select ") + r.sub);
    c.onclick = (e) => {
      const i = hits.indexOf(r);
      if (e.shiftKey && anchor !== null) {
        for (const x of hits.slice(
          Math.min(i, anchor),
          Math.max(i, anchor) + 1,
        ))
          c.checked ? selected.add(x) : selected.delete(x);
        draw();
      } else {
        c.checked ? selected.add(r) : selected.delete(r);
        selection();
      }
      anchor = i;
    };
    let b = node(row, "button", "", () => {
      read(r);
      if (window.innerWidth <= 760) $("reader").scrollIntoView();
    });
    b.setAttribute("aria-keyshortcuts", "Space X");
    b.title = [r.from, r.sub, r.to].filter(Boolean).join("\n");
    b.className = (r === current ? "active " : "") + (r.out ? "out" : "");
    node(
      b,
      "small",
      r.time
        ? new Date(r.time).toLocaleDateString(english ? "en-US" : "es-AR")
        : "",
    );
    node(
      b,
      "b",
      (r.out ? (english ? "Excluded · " : "Excluido · ") : "") +
        (r.from || r.addr),
    );
    node(b, "span", r.sub);
    node(b, "small", size(r.len));
    node(
      b,
      "span",
      r.to ? T("Para ", "To ") + r.to : outlookPath(r.labels) || "—",
    );
  }
}
$("prev").onclick = () => {
  pg--;
  draw();
  $("list").scrollTop = 0;
};
$("next").onclick = () => {
  pg++;
  draw();
  $("list").scrollTop = 0;
};
$("clear").onclick = reset;
for (let id of ["group", "sort", "sender"]) $(id).onchange = filter;
function filterPending() {
  if ($("checkPage").disabled) filter();
}
let timer;
$("q").oninput = () => {
  clearTimeout(timer);
  $("export").disabled = true;
  for (let id of [
    "checkAll",
    "only",
    "remove",
    "restore",
    "checkPage",
    "applySelection",
    "recover",
  ])
    $(id).disabled = true;
  timer = setTimeout(filter, 220);
};
function ask(title, s, label, fn) {
  $("title").textContent = title;
  $("summary").textContent = s;
  $("yes").textContent = label;
  $("yes").onclick = () => {
    $("review").close();
    fn();
  };
  $("review").showModal();
}
$("no").onclick = () => $("review").close();
function mark(set, v) {
  let changed = set.filter((r) => r.out !== v);
  if (!changed.length) return;
  function apply() {
    for (let r of changed) r.out = v;
    historyList.push([changed, !v]);
    if (historyList.length > 30) historyList.shift();
    refresh();
  }
  if (changed.length > 1)
    ask(
      (v
        ? english
          ? "Exclude "
          : "Excluir "
        : english
          ? "Restore "
          : "Restaurar ") +
        changed.length +
        (english ? " messages" : " mensajes"),
      (english
        ? "This affects the indicated messages ("
        : "Se aplicará a los mensajes indicados (") +
        size(changed.reduce((n, r) => n + r.len, 0)) +
        (english
          ? "). The original stays untouched."
          : "). El original queda intacto."),
      v ? (english ? "Exclude" : "Excluir") : english ? "Restore" : "Restaurar",
      apply,
    );
  else apply();
}
$("only").onclick = () => {
  let keep = new Set(hits);
  ask(
    english ? "Keep only these results?" : "¿Conservar solo estos resultados?",
    (english
      ? "This replaces previous marks. Messages to keep: "
      : "Se reemplazarán las marcas anteriores. Mensajes que se conservarán: ") +
      hits.length +
      (english ? ". Messages to exclude: " : ". Se excluirán: ") +
      (rows.length - hits.length),
    english ? "Keep only these" : "Conservar solo estos",
    () => {
      let diff = rows.filter((r) => r.out === keep.has(r));
      for (let r of diff) r.out = !r.out;
      historyList.push([diff, null]);
      if (historyList.length > 30) historyList.shift();
      reset();
      if (current) read(current);
    },
  );
};
function refresh() {
  filter();
  if (current) read(current);
}
$("remove").onclick = () => mark(hits, true);
$("restore").onclick = () => mark(hits, false);
$("undo").onclick = () => {
  let [set, v] = historyList.pop();
  for (let r of set) r.out = v === null ? !r.out : v;
  refresh();
};
function download(blob, name) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name.replace(/[\\/:*?"<>|\x00-\x1f\u202e]/g, "_");
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
let includeCredit = true;
function creditText() {
  return T(
    "Exportado con Local Mail Explorer · Creado en Suiza por ",
    "Exported with Local Mail Explorer · Made in Switzerland by ",
  );
}
function creditChoice(parent) {
  const label = node(parent, "label", "");
  label.className = "creditChoice";
  const input = node(label, "input", "");
  input.type = "checkbox";
  input.checked = includeCredit;
  label.append(
    T(
      "Incluir un pie en PDF e impresiones para que otros descubran Local Mail Explorer",
      "Include a footer on PDFs and printouts to help others discover Local Mail Explorer",
    ),
  );
  input.onchange = () => {
    includeCredit = input.checked;
    document
      .querySelectorAll(".creditChoice input")
      .forEach((c) => (c.checked = includeCredit));
    document
      .querySelectorAll(".printCredit")
      .forEach((line) => (line.hidden = !includeCredit));
  };
  return label;
}
async function read(r) {
  media.clear();
  current = r;
  let id = ++stamp;
  const list = $("list");
  for (let [i, b] of list.querySelectorAll("button").entries())
    b.classList.toggle("active", hits[pg * 80 + i] === r);
  let el = $("reader");
  el.replaceChildren();
  el.scrollTop = 0;
  node(
    el,
    "strong",
    r.out
      ? english
        ? "Excluded from copy"
        : "Excluido de la copia"
      : english
        ? "Included in copy"
        : "Incluido en la copia",
  );
  node(el, "h2", r.sub);
  node(
    el,
    "div",
    (english ? "From " : "De ") +
      r.from +
      (english ? "\nTo " : "\nPara ") +
      r.to +
      (r.cc ? "\nCC " + r.cc : "") +
      "\n" +
      (r.time
        ? new Date(r.time).toLocaleString(english ? "en-US" : "es-AR")
        : "") +
      " · " +
      size(r.len) +
      "\n" +
      outlookPath(r.labels),
  );
  let bar = node(el, "div", "");
  bar.className = "bar";

  const attachmentRow = node(el, "div", "");
  attachmentRow.className = "attachments";
  attachmentRow.hidden = true;
  const privacy = node(el, "small", "");
  privacy.className = "privacy";
  privacy.hidden = true;
  const box = node(el, "div", T("Leyendo…", "Reading…"));
  box.id = "body";
  node(
    bar,
    "button",
    r.out ? T("Restaurar", "Restore") : T("Excluir", "Exclude"),
    () => mark([r], !r.out),
  );
  node(bar, "button", T("Exportar a EML", "Export to EML"), () =>
    exportPanel([r], "eml", true),
  );
  decorateButton(bar.children[0], r.out ? "undo" : "remove");
  decorateButton(bar.children[1], "mail");
  try {
    const mail = await readMail(r);
    if (id !== stamp) return;
    node(bar, "button", T("Exportar a PDF", "Export to PDF"), () =>
      exportPanel([r], "pdf", true),
    );
    node(bar, "button", T("Imprimir", "Print"), async () => {
      await Promise.allSettled(
        [...box.querySelectorAll("img")].map((img) => img.decode()),
      );
      if (id === stamp) window.print();
    });
    const choice = creditChoice(el);
    bar.after(choice);
    const line = node(el, "div", creditText());
    line.className = "printCredit";
    line.hidden = !includeCredit;
    const link = node(line, "a", "11Ducks");
    link.href = "https://11ducks.com/";
    bar.children[2].prepend(fileIcon("mail.pdf"));
    decorateButton(bar.children[3], "print");
    let rich = !!mail.html;
    function paint() {
      box.className = rich ? "rich" : "";
      const state = { reader: true, slots: [] };
      if (rich)
        box.replaceChildren(cleanHtml(mail.html, media, mail.files, state));
      else box.textContent = mail.text;
      imageNotice(privacy, box, state, T, paint);
      if (!box.textContent.trim() && !box.querySelector("img,.remoteSlot"))
        box.textContent = mail.text || "";
      if (rich || !mail.html)
        showPhotos(
          box,
          mail.files,
          media,
          T("Imágenes adjuntas", "Attached pictures"),
        );
      if (!box.textContent.trim() && !box.querySelector("img,.remoteSlot"))
        box.textContent = T("Sin texto disponible", "No readable text");
    }
    if (mail.html) {
      const toggle = node(bar, "button", "", () => {
        rich = !rich;
        toggle.textContent = rich ? T("Solo texto", "Plain text") : "HTML";
        paint();
      });
      toggle.textContent = T("Solo texto", "Plain text");
      toggle.title = T(
        "Cambiar entre texto y HTML",
        "Switch between text and HTML",
      );
    }
    paint();
    if (mail.files.length) {
      if (mail.files.length > 4) {
        const more = document.createElement("details");
        bar.parentNode.insertBefore(more, attachmentRow);
        node(
          more,
          "summary",
          T("Ver adjuntos", "View attachments") +
            " (" +
            mail.files.length +
            ")",
        );
        more.className = "moreFiles";
        more.append(attachmentRow);
      }
      attachmentRow.hidden = false;
      const title = node(
        attachmentRow,
        "div",
        T("Adjuntos", "Attachments") + " · " + mail.files.length,
      );
      title.prepend(icon("clip"));
      for (const f of mail.files) {
        const [name, bytes] = f;
        const b = node(attachmentRow, "button", "", () =>
          download(new Blob([bytes]), safeName(name)),
        );
        b.title = T("Descargar ", "Download ") + name;
        const url = media.url(f);
        if (url) {
          const thumb = node(b, "img", "");
          thumb.alt = "";
          thumb.loading = "lazy";
          thumb.src = url;
          thumb.onerror = () => thumb.replaceWith(fileIcon(name));
        } else b.append(fileIcon(name));
        const info = node(b, "span", "");
        node(info, "b", name);
        node(info, "small", size(bytes.length));
        b.append(icon("down"));
      }
    }
  } catch (e) {
    if (id === stamp)
      box.textContent =
        T(
          "Vista previa no disponible. Probá EML. ",
          "Preview unavailable. Try EML. ",
        ) + e.message;
  }
}
let sumSize = 0;
function labelsUI() {
  addressBook.label();
  for (const [id, name] of [
    ["folderGrip", T("Carpetas", "Folders")],
    ["listGrip", T("Mensajes", "Messages")],
  ]) {
    const h = $(id);
    h.title =
      name +
      T(
        " · Arrastrá o usá ← →. Doble clic para restablecer.",
        " · Drag or use ← →. Double-click to reset.",
      );
    h.setAttribute("aria-label", h.title);
  }
  $("reader").setAttribute(
    "aria-label",
    T("Vista del mensaje", "Message preview"),
  );
  $("quick").textContent = T(
    "Abrí un MBOX, PST u OST, o varios EML o MSG del mismo tipo. Descomprimí los ZIP primero. La lectura de Outlook es experimental.",
    "Choose one MBOX, PST or OST, or multiple EML or MSG files of the same type. Unzip Google Takeout first. Outlook support is experimental.",
  );

  $("bulkLabel").textContent = T("Organizar resultados", "Manage results");
  $("start").textContent = T("Abrir correo", "Open mail");
  $("intro").textContent = T(
    "Buscá correos y guardá copias. Tus mensajes, adjuntos y contactos se quedan en tu computadora. No subimos tus archivos ni pedimos una cuenta. No recopilamos estadísticas de uso.",
    "Search your mail and save copies. Your emails, attachments and contacts stay on your computer. No uploads, accounts or analytics.",
  );
  $("orDrop").textContent = T(
    "o arrastrá los archivos aquí",
    "or drop files here",
  );
  $("tools").textContent = T("Herramientas", "Tools");
  $("deep").textContent = T("Texto completo", "Full text");
  $("checkAll").textContent = T("Marcar resultados", "Select results");
  $("note").textContent = T(
    "Las marcas son temporales. Cambiar los filtros borra la selección. / Buscar · ↑ ↓ (K/J) Navegar · Espacio o X para marcar",
    "Marks are temporary. Changing filters clears selection. / Search · ↑ ↓ (K/J) Navigate · Space or X to select",
  );
  $("warning").hidden = !!window.showSaveFilePicker;
  $("warning").textContent = T(
    "Descargas conjuntas limitadas a 256 MiB. Usá Chrome o Edge para exportaciones grandes.",
    "Batch downloads limited to 256 MiB. Use Chrome or Edge for large exports.",
  );
  if (rows.length) warnings();
}
function helpExtras(el, q) {
  const privacy = q(
    "¿Cómo elimino el índice local?",
    "How do I remove saved indexes?",
    "Eliminá todos los índices de este almacenamiento local. También podés borrar los datos del navegador.",
    "Erase indexes in this browser storage area. Browser data settings also allow clearing local storage.",
  );
  node(privacy, "button", T("Borrar índices", "Erase saved indexes"), () => {
    $("help").close();
    eraseIndexes();
  });
  const license = q(
    "Licencia y proyecto",
    "License and project",
    "Local Mail Explorer · " +
      $("buildVersion").textContent +
      " · Licencia MIT",
    "Local Mail Explorer · " + $("buildVersion").textContent + " · MIT license",
  );
  const project = node(license, "a", "GitHub · 11DucksAI ↗");
  project.href = "https://github.com/11DucksAI/Local-Mail-Explorer";
  project.rel = "noopener noreferrer";
  project.target = "_blank";
  node(license, "pre", APP_LICENSE);
  const favor = node(el, "div", "");
  favor.className = "feedback";
  favor.id = "favor";
  node(favor, "strong", T("Un pequeño favor", "A small favor"));
  node(
    favor,
    "p",
    T(
      "Local Mail Explorer es gratis para uso personal y comercial. Si te resulta útil, compartilo o dale una estrella en GitHub.",
      "Local Mail Explorer is free for personal and commercial use. If it helps you, please share it or give the project a star on GitHub.",
    ),
  );
  node(
    favor,
    "p",
    T(
      "Si creás algo a partir de este proyecto, te agradecemos que incluyas un enlace visible a 11Ducks. Es opcional y ayuda a que más personas descubran nuestras herramientas gratuitas.",
      "If you build on this project, we’d appreciate a visible link to 11Ducks. It’s optional and helps others discover our free tools.",
    ),
  );
  for (const [label, url] of [
    [T("Dale una estrella en GitHub", "Star on GitHub"), project.href],
    ["11Ducks", "https://11ducks.com/"],
  ]) {
    const link = node(favor, "a", label + " ↗");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }
  const feedback = node(el, "div", "");
  feedback.className = "feedback";
  node(
    feedback,
    "strong",
    T(
      "Ayudanos a mejorar Local Mail Explorer",
      "Help improve Local Mail Explorer",
    ),
  );
  node(
    feedback,
    "p",
    T(
      "Los informes de GitHub pueden ser públicos. No incluyas correos, direcciones, adjuntos ni capturas con datos privados.",
      "GitHub reports may be public. Leave out emails, addresses, attachments and screenshots with private information.",
    ),
  );
  for (const [title, label] of [
    ["Bug", T("Informar un problema", "Report an issue")],
    ["Idea", T("Sugerir una mejora", "Suggest an improvement")],
  ]) {
    const a = node(feedback, "a", label + " ↗");
    a.href =
      "https://github.com/11DucksAI/Local-Mail-Explorer/issues/new?title=" +
      encodeURIComponent("[" + title + "] ");
    a.rel = "noopener noreferrer";
    a.target = "_blank";
  }
  const credits = q(
    "Componentes y licencias",
    "Components & licenses",
    "Incluidos en este archivo. Los enlaces abren las fichas de cada versión.",
    "Bundled in this file. Links open each exact package version and its source information.",
  );
  credits.id = "credits";
  node(
    credits,
    "p",
    T(
      "El editor de contactos, el ajuste de fotos con Canvas y la exportación vCard son módulos de 11Ducks con licencia MIT incluidos en este HTML.",
      "The contact editor, Canvas photo resizer and vCard exporter are MIT-licensed 11Ducks modules bundled in this HTML.",
    ),
  );
  const purpose = {
    pstpeek: ["Lectura de Outlook", "Outlook reading"],
    "postal-mime": ["Análisis MIME", "MIME parsing"],
    dompurify: ["HTML seguro", "HTML sanitization"],
    "@zip.js/zip.js": ["Exportación ZIP", "ZIP export"],
    "pdf-lib": ["Documentos PDF", "PDF documents"],
    "@noble/hashes": ["Huellas de archivos", "File fingerprints"],
    fflate: ["Descompresión OST", "OST decompression"],
    buffer: ["Datos binarios", "Binary data"],
    "base64-js": ["Texto Base64", "Base64 encoding"],
    ieee754: ["Números binarios", "Binary numbers"],
    "@pdf-lib/standard-fonts": ["Fuentes PDF", "PDF fonts"],
    "@pdf-lib/upng": ["Imágenes PNG", "PNG images"],
    pako: ["Compresión", "Compression"],
    tslib: ["Funciones de TypeScript", "TypeScript helpers"],
  };
  for (const item of THIRD_PARTY) {
    const d = node(credits, "details", "");
    node(d, "summary", item.name + " " + item.version + " · " + item.license);
    if (purpose[item.name]) node(d, "p", T(...purpose[item.name]));
    const a = node(d, "a", T("Ver paquete ↗", "Package ↗"));
    a.href = item.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    if (item.repo) {
      const repo = node(d, "a", T("Código ↗", "Source ↗"));
      repo.href = item.repo;
      repo.target = "_blank";
      repo.rel = "noopener noreferrer";
    }
    node(d, "pre", item.notice);
  }
}
function infoText() {
  return (
    src.name +
    " · " +
    size(src.size) +
    " · " +
    N(rows.length) +
    (rows.length === 1
      ? T(" mensaje", " message")
      : T(" mensajes", " messages"))
  );
}
function warnings() {
  const msgs = [];
  if (["pst", "ost", "msg"].includes(kind))
    msgs.push(
      T(
        "Outlook experimental. Lectura parcial posible. Tamaños estimados. Verificá la copia y conservá el original.",
        "Experimental Outlook reader. Results can be partial. Sizes are estimates. Verify exports and keep the original.",
      ),
    );
  if (kind === "ost")
    msgs.push(
      T(
        "El caché puede omitir mensajes y adjuntos.",
        "This cache may omit messages and attachments.",
      ),
    );
  if (skipped)
    msgs.push(T("Errores detectados: ", "Detected read errors: ") + skipped);
  $("caution").textContent = msgs.join(" ");
}
async function load(input) {
  if (!input.length || busy || document.querySelector("dialog[open]")) return;
  if (
    (rows.length || addressBook.has()) &&
    !confirm(
      addressBook.dirty()
        ? T(
            "¿Cambiar de archivo y descartar los cambios de los contactos de Outlook y las marcas?",
            "Switch files and discard your Outlook contact edits and temporary mail marks?",
          )
        : T(
            "¿Cambiar de archivo y perder las marcas?",
            "Switch files and discard temporary marks?",
          ),
    )
  )
    return;
  lock(true);
  $("app").hidden = true;
  window.scrollTo(0, 0);
  const records = [];
  const started = performance.now();
  $("loadDetails").hidden = $("elapsed").hidden = false;
  $("loadTitle").textContent = T(
    "Estamos abriendo tu correo…",
    "Please wait while we open your mail…",
  );
  $("loadFile").textContent =
    (input.length === 1
      ? input[0].name
      : N(input.length) + T(" archivos", " files")) +
    " · " +
    size(input.reduce((sum, f) => sum + f.size, 0));
  $("loadHint").textContent = T(
    "Leemos los mensajes en esta computadora sin modificar los originales. Los archivos grandes pueden tardar varios minutos. Mantené esta pestaña abierta.",
    "Your mail is read on this computer. The original files stay unchanged. Large archives can take several minutes. Keep this tab open.",
  );
  function elapsed() {
    const seconds = Math.floor((performance.now() - started) / 1000);
    $("elapsed").textContent =
      T("Tiempo transcurrido ", "Elapsed ") +
      Math.floor(seconds / 60) +
      ":" +
      String(seconds % 60).padStart(2, "0");
  }
  elapsed();
  const clock = setInterval(elapsed, 1000);
  status(T("Detectando formato…", "Identifying format…"));
  let next,
    errors = 0,
    hierarchy = [],
    data = [];
  try {
    for (const f of input) {
      check();
      const type = await detect(f);
      if (
        (next && next !== type) ||
        (input.length > 1 && !["eml", "msg"].includes(type))
      )
        throw Error(
          T(
            "Elegí un archivo o varios EML o varios MSG.",
            "Choose a single archive or a set of EML or MSG files of the same type.",
          ),
        );
      next = type;
    }
    if (next === "mbox")
      data = await scan(input[0], {
        english,
        status,
        check,
        size,
        progress,
      });
    else if (next === "eml") {
      for (const [idx, f] of input.entries()) {
        check();
        data.push(await emlMetadata(f, idx));
        progress((idx + 1) / input.length);
        status(N(idx + 1) + " / " + N(input.length) + " EML");
      }
    } else {
      opening = outlookClient(WORKER_CODE);
      progress(0);
      if (next !== "msg") {
        status(
          T(
            "Buscando carpetas y contando mensajes…",
            "Finding folders and counting messages…",
          ),
        );
        $("loadHint").textContent = T(
          "Primero revisamos las carpetas en esta computadora. El porcentaje aparecerá cuando sepamos cuántos mensajes hay. Esto puede tardar varios minutos. Mantené esta pestaña abierta.",
          "First we check the folders on this computer. Once we know how many messages there are, you’ll see a percentage. This can take several minutes. Keep this tab open.",
        );
        $("pct").hidden = $("progress").hidden = true;
      }
      try {
        const res = await opening.request(
          { files: input, msg: next === "msg" },
          (d) => {
            if (d.hierarchy?.length) hierarchy = d.hierarchy;
            data.push(...d.batch);
            if (d.cards?.length) records.push(...d.cards);
            if (d.total) {
              if ($("progress").hidden) {
                $("pct").hidden = $("progress").hidden = false;
                $("loadHint").textContent = T(
                  "Estamos preparando la lista de mensajes para que puedas buscar en ella. Los archivos grandes pueden tardar varios minutos. El original no se modifica.",
                  "We’re building a searchable message list. Large archives can take several minutes. Your original file stays unchanged.",
                );
              }
              const done = d.count + d.skipped;
              progress(done / d.total);
              status(
                N(done) +
                  T(" de ", " of ") +
                  N(d.total) +
                  T(" elementos procesados", " items processed") +
                  (d.skipped
                    ? T(" · Omitidos: ", " · Skipped: ") + N(d.skipped)
                    : ""),
              );
            }
          },
        );
        errors = res.skipped;
        next = res.kind;
      } catch (e) {
        check();
        if (!data.length && !records.length) throw e;
        errors++;
      }
    }
    check();
    if (!data.length && !records.length)
      throw Error(
        T(
          "No se encontraron mensajes legibles.",
          "No readable messages found.",
        ),
      );
    for (const c of records)
      if (c.resize) {
        check();
        status(
          T("Preparando fotos de contactos…", "Preparing contact photos…"),
        );
        try {
          c.photo = await photoData(c.resize);
        } catch {
          c.partial = true;
        }
        delete c.resize;
      }
    status(T("Organizando mensajes…", "Organizing messages…"));
    progress(1);
    await new Promise((resolve) => setTimeout(resolve, 32));
    check();
    data.forEach(decorate);
    const nextTree = outlookFolders(hierarchy, data);
    client?.close();
    client = opening;
    opening = null;
    files = input;
    skipped = errors;
    kind = next;
    indexKey = "";
    rows = data;
    addressBook.replace(records, input[0].name);
    folderTree = nextTree;
    src =
      input.length === 1
        ? input[0]
        : {
            name: input.length + " × " + kind.toUpperCase(),
            size: input.reduce((a, f) => a + f.size, 0),
          };
    sumSize = rows.reduce((n, r) => n + r.len, 0);
    historyList = [];
    media.clear();
    current = null;
    stamp++;
    $("reader").textContent = T(
      "Elegí un mensaje para leerlo.",
      "Select a message to read it.",
    );
    $("app").hidden = !rows.length;
    $("openBtn").hidden = false;
    $("info").textContent = infoText();
    warnings();
    indexMail();
    if (kind === "mbox" || kind === "eml")
      folderTree = labelFolders(folders, rows);
    $("sender").replaceChildren(new Option("", ""));
    reset();
    status("");
    if (!rows.length && records.length) addressBook.open();
  } catch (e) {
    opening?.close();
    opening = null;
    status(stop ? T("Cancelado", "Canceled") : e.message);
  } finally {
    $("app").hidden = !rows.length;
    clearInterval(clock);
    $("loadDetails").hidden = $("elapsed").hidden = true;
    $("loadFile").textContent = "";
    lock(false);
  }
}
$("file").onchange = (e) => {
  load(Array.from(e.target.files));
  e.target.value = "";
};
$("start").onclick = $("openBtn").onclick = () => $("file").click();
$("cancel").onclick = () => {
  stop = true;
  opening?.close();
};
document.addEventListener("dragover", (e) => {
  e.preventDefault();
  if (!busy && e.dataTransfer.types.includes("Files"))
    document.body.classList.add("dragging");
});
document.addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) document.body.classList.remove("dragging");
});
document.addEventListener("drop", (e) => {
  e.preventDefault();
  document.body.classList.remove("dragging");
  load(Array.from(e.dataTransfer.files));
});
function rawMail(r) {
  if (r.ref) return client.request({ ref: r.ref });
  if (kind === "eml") return files[r.idx];
  return src.slice(r.pos + r.skip, r.pos + r.len, "message/rfc822");
}
async function readMail(r) {
  return mime(await rawMail(r));
}
async function searchable(r, sequential) {
  if (r.ref) {
    const m = await client.request({ ref: r.ref, text: true });
    return [m.text || htmlText(m.html), ...m.names].join(" ");
  }
  const m = sequential ? await mime(await sequential(r)) : await readMail(r);
  return [m.text, ...m.files.map((a) => a[0])].join(" ");
}
function panel(title) {
  $("actionTitle").textContent = title;
  const root = $("options");
  root.replaceChildren();
  $("actions").showModal();
  return root;
}
const action = (root, text, fn) =>
  node(root, "button", text, () => {
    $("actions").close();
    fn();
  });
async function task(fn) {
  if (busy) return;
  lock(true);
  try {
    await fn();
  } catch (e) {
    status(
      stop || e.name === "AbortError"
        ? T("Cancelado", "Canceled")
        : e.name === "QuotaExceededError"
          ? T(
              "Espacio insuficiente. Buscá sin guardar el índice.",
              "Insufficient browser storage. Retry without saving an index.",
            )
          : e.message,
    );
  } finally {
    lock(false);
  }
}
function progress(n) {
  const fraction = Math.max(0, Math.min(1, n));
  $("progress").value = fraction;
  $("pct").textContent = Math.floor(fraction * 100) + "%";
}
function subset(group, label) {
  reset();
  restriction = group;
  reason = label;
  filter();
}
function searchPanel() {
  const el = panel(T("Buscar en todo el archivo", "Search entire archive"));
  const term = node(el, "input", "");
  term.type = "search";
  term.value = $("q").value;
  term.placeholder = T(
    "Texto, dirección o adjunto",
    "Text, address or attachment name",
  );
  term.setAttribute("aria-label", term.placeholder);
  term.style.width = "100%";
  node(
    el,
    "p",
    T(
      "Incluye texto de los mensajes y nombres de adjuntos. Puede tardar varios minutos.",
      "Search message text, headers and attachment names. Scanning may take several minutes.",
    ),
  );
  const label = node(el, "label", ""),
    persist = node(label, "input", "");
  persist.type = "checkbox";
  node(
    label,
    "span",
    T(
      "Guardar o reutilizar un índice sin cifrar en este navegador. No usar en equipos compartidos.",
      "Save or reuse an unencrypted text index in this browser. Avoid on shared devices.",
    ),
  );
  const go = action(el, T("Buscar", "Search"), () =>
    task(async () => {
      const value = term.value.trim();
      if (!value) return;
      if (persist.checked && !indexKey) {
        status(T("Verificando archivos…", "Verifying files…"));
        indexKey = await fingerprint(files, check, progress);
      }
      status(T("Buscando…", "Searching…"));
      const sequential = kind === "mbox" ? sequentialReader(src) : null;
      const res = await fullSearch(
        rows,
        value,
        (r) => searchable(r, sequential),
        persist.checked ? indexKey : "",
        check,
        progress,
      );
      check();
      subset(res.matches, "“" + value + "”");
      status(
        N(res.matches.size) +
          T(" resultados · Omitidos: ", " matches · Skipped: ") +
          res.skipped +
          T(" · Reutilizados: ", " · Cached: ") +
          res.cached,
      );
    }),
  );
  term.onkeydown = (e) => {
    if (e.key === "Enter") go.click();
  };
  term.focus();
}
$("deep").onclick = searchPanel;
$("tools").onclick = () => {
  const el = panel(T("Herramientas", "Tools"));
  action(el, T("Buscar en texto completo", "Search full text"), searchPanel);
  action(
    el,
    T(
      "Buscar copias idénticas en todo el archivo",
      "Find exact duplicate copies across this archive",
    ),
    () =>
      task(async () => {
        status(T("Comparando mensajes…", "Comparing messages…"));
        const { extra, missed } = await duplicates(
          rows,
          kind === "mbox" ? sequentialReader(src) : rawMail,
          check,
          progress,
        );
        check();
        subset(extra, T("Copias adicionales", "Extra copies"));
        status(
          N(extra.size) +
            T(
              " copias adicionales. Se omite la primera de cada grupo en esta vista. Errores: ",
              " extra copies. The first of each group is hidden in this view. Read errors: ",
            ) +
            missed,
        );
      }),
  );
  action(
    el,
    T("Borrar todos los índices locales", "Erase all local text indexes"),
    eraseIndexes,
  );
  action(el, T("Diagnóstico de imágenes", "Check images"), () =>
    task(checkImages),
  );
};
// Decode MIME on demand. Cache only image flags on the current archive's rows.
async function pictureRows(full) {
  if (kind !== "mbox" && kind !== "eml") return rows;
  const quick =
    !full && rows.length > 120 && rows.some((r) => r.pictures === undefined);
  const scope = quick
    ? Array.from(
        { length: 120 },
        (_, i) => rows[Math.floor(((i + 0.5) * rows.length) / 120)],
      )
    : rows;
  const sequential =
    kind === "mbox" && !quick ? sequentialReader(src) : rawMail;
  let tick = performance.now();
  for (const [i, r] of scope.entries()) {
    check();
    if (r.pictures !== undefined) continue;
    if (i === 0 || performance.now() - tick > 100) {
      status(
        T("Buscando imágenes · ", "Checking images · ") +
          N(i) +
          " / " +
          N(scope.length),
      );
      progress((0.9 * i) / scope.length);
      await new Promise((resolve) => setTimeout(resolve, 0));
      tick = performance.now();
      check();
    }
    if (r.len - (r.skip || 0) > 64 * 1024 ** 2) {
      r.pictures = 16;
      continue;
    }
    try {
      r.pictures = await mimePictures(await sequential(r));
    } catch (e) {
      if (e.name === "NotReadableError" || e.name === "NotFoundError") throw e;
      r.pictures = 32;
    }
  }
  return scope;
}
async function checkImages(full = false) {
  const scope = await pictureRows(full);
  const partial = scope.length < rows.length;
  const missed = scope.filter((r) => r.pictures & 48).length;
  const offset = kind === "mbox" || kind === "eml" ? 0.9 : 0;

  status(T("Verificando imágenes locales…", "Checking local pictures…"));
  const { inBody, asFile, verified, unconfirmed, failed, skipped, n } =
    await sampleImages(scope, readMail, cleanHtml, check, (fraction) =>
      progress(offset + (1 - offset) * fraction),
    );
  status("");
  const el = panel(T("Diagnóstico de imágenes", "Image check"));
  node(
    el,
    "strong",
    (partial
      ? T("Muestra rápida", "Quick sample")
      : T("Archivo completo", "Whole archive")) +
      " · " +
      N(scope.length - missed) +
      " / " +
      N(rows.length) +
      T(" mensajes analizados", " messages checked"),
  );
  if (missed)
    node(
      el,
      "p",
      T(
        "Omitidos por tamaño (más de 64 MiB) o error de lectura · ",
        "Over 64 MiB or unreadable · ",
      ) + N(missed),
    );
  if (partial) {
    node(
      el,
      "p",
      T(
        "Los recuentos corresponden a la muestra. Analizar todo el archivo puede tardar varios minutos. Podés cancelar.",
        "Counts cover the sample. Checking the entire archive may take several minutes. You can cancel at any time.",
      ),
    );
    action(el, T("Analizar todo el archivo", "Check entire archive"), () =>
      task(() => checkImages(true)),
    );
  }
  node(
    el,
    "p",
    T(
      "Las categorías pueden coincidir. Abrir un grupo cambia los filtros y borra la selección.",
      "Categories can overlap. Opening a group resets filters and selection.",
    ),
  );
  function group(label, set) {
    const b = action(el, label + " · " + N(set.size), () => subset(set, label));
    b.disabled = !set.size;
  }
  group(
    T("Posibles imágenes adjuntas", "Possible image attachments"),
    new Set(scope.filter((r) => r.pictures & 1)),
  );
  group(
    T(
      "Referencias internas o imágenes en HTML",
      "Inline references or image data",
    ),
    new Set(scope.filter((r) => r.pictures & 10)),
  );
  group(
    T("Enlaces a imágenes externas bloqueadas", "Blocked external image links"),
    new Set(scope.filter((r) => r.pictures & 4)),
  );
  node(el, "h3", T("Muestra local", "Local sample") + " · " + N(n));
  node(
    el,
    "p",
    T(
      "Hasta 12 mensajes con posibles imágenes locales y 3 imágenes por mensaje. Un enlace externo por sí solo no contiene la imagen.",
      "Up to 12 messages with possible local pictures and 3 images per message. An external link alone contains no picture.",
    ),
  );
  group(T("Con imágenes verificadas", "Verified pictures"), verified);
  group(T("Verificadas en el cuerpo", "Verified inline"), inBody);
  group(
    T("Solo se verificó el adjunto", "Verified as attachment only"),
    asFile,
  );
  group(T("Sin imagen verificable", "No picture verified"), unconfirmed);
  node(
    el,
    "p",
    T("Omitidos por tamaño", "Skipped for size") +
      " · " +
      N(skipped) +
      T(" / Errores de lectura", " / Read errors") +
      " · " +
      N(failed),
  );
  node(
    el,
    "p",
    T(
      "Puede faltar el archivo o tener un formato incompatible. No se descargó nada.",
      "Unverified pictures may be missing, unsupported or beyond preview limits. Nothing was fetched.",
    ),
  );
}
$("checkAll").onclick = () => {
  selected = new Set(hits);
  draw();
};
const preferences = {
  date: true,
  sender: true,
  subject: true,
  rich: true,
  images: true,
  headers: true,
  attachments: true,
};
$("export").onclick = () =>
  exportPanel(
    selected.size ? hits.filter((r) => selected.has(r)) : hits.slice(),
    "pdf",
  );
function exportPanel(set, format, single = false) {
  const el = panel(
    T("Exportar", "Export") +
      " · " +
      N(set.length) +
      T(
        set.length === 1 ? " mensaje" : " mensajes",
        set.length === 1 ? " message" : " messages",
      ),
  );
  const group = node(el, "div", "");
  group.className = "formatGrid";
  const excludedCount = set.filter((r) => r.out).length;
  if (excludedCount)
    node(
      el,
      "p",
      T(
        "Se incluyen mensajes marcados como excluidos. Total ",
        "Includes messages marked excluded · ",
      ) + N(excludedCount),
    ).className = "out";
  const formats = [
    ["mbox", "Archivo MBOX", "MBOX archive"],
    ["emls", "Mensajes EML en ZIP", "EML files in ZIP"],
    [
      "pdf",
      set.length === 1 ? "Documento PDF" : "Un PDF combinado",
      set.length === 1 ? "PDF document" : "One combined PDF",
    ],
    ["pdfs", "PDF separados en ZIP", "Separate PDFs in ZIP"],
    ["attachments", "Adjuntos en ZIP", "Attachments in ZIP"],
    ["csv", "Inventario CSV", "CSV inventory"],
  ];
  if (set.length === 1)
    formats.splice(1, 0, ["eml", "Mensaje EML", "EML message"]);
  for (const [fmt, es, en] of formats) {
    if (single && !["eml", "pdf"].includes(fmt)) continue;
    const b = node(group, "button", T(es, en), () => {
      format = fmt;
      refresh();
    });
    b.dataset.format = fmt;
    b.prepend(
      fmt === "attachments"
        ? icon("clip")
        : fileIcon("mail." + ({ pdfs: "pdf", emls: "eml" }[fmt] || fmt)),
    );
  }
  const fields = (es, en) => {
    const box = node(el, "fieldset", "");
    box.className = "prefs";
    node(box, "legend", T(es, en));
    return box;
  };
  const names = fields("Nombre de archivo", "File name");
  function opt(parent, key, es, en) {
    const l = node(parent, "label", ""),
      c = node(l, "input", "");
    c.type = "checkbox";
    c.id = "opt-" + key;
    c.checked = preferences[key];
    l.append(T(es, en));
    c.onchange = () => {
      preferences[key] = c.checked;
      refresh();
    };
  }
  opt(names, "date", "Fecha (UTC)", "Date (UTC)");
  opt(names, "sender", "Remitente", "Sender");
  opt(names, "subject", "Asunto", "Subject");
  const nameHint = node(names, "small", "");
  nameHint.id = "nameHint";
  const preview = node(names, "output", "");
  preview.id = "previewName";
  const custom = node(names, "input", "");
  custom.type = "text";
  custom.id = "customName";
  custom.autocomplete = "off";
  custom.placeholder = T(
    "Nombre personalizado (opcional)",
    "Custom file name (optional)",
  );
  custom.setAttribute("aria-label", custom.placeholder);
  custom.setAttribute("aria-describedby", "previewName");
  custom.oninput = refresh;
  const pdf = fields("Opciones de PDF", "PDF options");
  opt(pdf, "rich", "Conservar formato", "Preserve formatting");
  opt(pdf, "images", "Incluir imágenes", "Include embedded images");
  opt(pdf, "headers", "Encabezados del mensaje", "Email headers");
  opt(
    pdf,
    "attachments",
    "Nombres y tamaños de adjuntos",
    "Attachment names and sizes",
  );
  creditChoice(pdf);
  const estimate = node(el, "div", "");
  estimate.id = "estimate";
  estimate.setAttribute("aria-live", "polite");
  const go = action(el, T("Exportar", "Export"), () =>
    runExport(format, set, format === "pdf" ? preview.textContent : ""),
  );
  go.id = "confirmExport";
  go.className = "main";
  go.prepend(icon("down"));
  const bytes = set.reduce((a, r) => a + r.len, 0);
  function refresh() {
    for (const b of group.children)
      b.setAttribute("aria-pressed", String(b.dataset.format === format));
    const isPDF = format === "pdf" || format === "pdfs";
    pdf.hidden = !isPDF;
    names.hidden = !(
      format === "eml" ||
      format === "emls" ||
      format === "pdfs" ||
      format === "attachments" ||
      format === "pdf"
    );
    const combined = format === "pdf" && set.length > 1;
    custom.hidden = format !== "pdf";
    const override = custom.hidden
      ? ""
      : custom.value
          .trim()
          .replace(/(?:\.pdf)+$/i, "")
          .trim();
    const invalid = !custom.hidden && custom.value.trim() && !override;
    const valid =
      !invalid &&
      (override ||
        preferences.date ||
        preferences.sender ||
        preferences.subject);
    go.disabled = !names.hidden && !valid;
    for (const input of names.querySelectorAll("input[type=checkbox]"))
      input.disabled = !!override;
    nameHint.hidden =
      !combined &&
      format !== "pdfs" &&
      format !== "emls" &&
      format !== "attachments";
    nameHint.textContent = combined
      ? override
        ? T(
            "Borrá el nombre personalizado para volver a usar los campos.",
            "Clear your custom name to use the fields again.",
          )
        : T(
            "Se usa el primer mensaje y el total. Podés elegir otro nombre abajo.",
            "Uses the first message and the total count. Enter a different name below if you prefer.",
          )
      : T("Ejemplo dentro del ZIP", "Example inside the ZIP");
    const base = override
      ? messageName({ sub: override }, { subject: true })
      : messageName(set[0], preferences);
    const count =
      combined && !override
        ? " - " + set.length + T(" mensajes", " messages")
        : "";
    preview.textContent = valid
      ? base +
        count +
        (format === "attachments" ? "/" : isPDF ? ".pdf" : ".eml")
      : T(
          "Elegí un campo o escribí un nombre válido",
          "Choose a field or enter a valid name",
        );
    if (!valid && custom.hidden)
      preview.textContent = T(
        "Elegí al menos un campo",
        "Choose at least one field",
      );
    const n = set.length;
    const est = isPDF
      ? n * 4900 + bytes * (preferences.images ? 0.55 : 0.07)
      : format === "csv"
        ? n * 210
        : format === "attachments"
          ? bytes * 0.56
          : bytes + (format === "emls" ? n * 260 : 0);
    estimate.textContent =
      T("Tamaño aproximado", "Estimated size") +
      " ≈ " +
      size(Math.round(est)) +
      (isPDF || format === "attachments"
        ? T(
            " · Puede variar según las imágenes y los adjuntos.",
            " · Varies with images and attachments.",
          )
        : "");
  }
  refresh();
}
$("save").onclick = () =>
  ask(
    T("Guardar MBOX limpio", "Save clean MBOX"),
    T("Se conservarán ", "Keep ") +
      N(rows.length - excluded) +
      " · " +
      (kind === "mbox"
        ? size(sumSize - bytes)
        : T("conversión a MBOX", "MBOX conversion")) +
      T(". Se omitirán ", ". Exclude ") +
      N(excluded) +
      T(". Elegí un archivo nuevo.", ". Choose a new file."),
    T("Elegir destino", "Choose destination"),
    () =>
      runExport(
        "mbox",
        rows.filter((r) => !r.out),
      ),
  );
function runExport(format, set, pdfName) {
  const options = {
    ...preferences,
    es: !english,
    credit: includeCredit ? creditText() + "11Ducks" : "",
  };
  return task(async () => {
    status(T("Preparando exportación…", "Preparing export…"));
    const ext = { mbox: "mbox", csv: "csv", pdf: "pdf" }[format] || "zip";
    const name =
      format === "pdf"
        ? pdfName
        : set.length === 1 && format === "eml"
          ? messageName(set[0], options) + "." + format
          : "Local-Mail-" + format + "." + ext;
    if (format === "eml") {
      const msg = await rawMail(set[0]);
      check();
      download(msg, name);
      status(
        T("Exportación preparada · ", "Export prepared · ") + size(msg.size),
      );
      return;
    }
    function report(fraction) {
      progress(fraction);
      if (format === "pdf" || format === "pdfs")
        status(
          T("Creando PDF", "Preparing PDF") +
            " · " +
            N(Math.round(fraction * set.length)) +
            " / " +
            N(set.length),
        );
    }
    const total = await output(
      name,
      async (write) => {
        if (format === "csv") await write(csv(set));
        else if (format === "mbox") {
          const original = kind === "mbox" ? src : null;
          let n = 0;
          const expected = set.reduce((v, r) => v + r.len, 0);
          for await (const bytes of mboxRecords(
            set,
            rawMail,
            original,
            check,
          )) {
            await write(bytes);
            n += bytes.size;
            progress(Math.min(1, n / expected));
          }
          if (original && n !== expected) throw Error("Unexpected MBOX length");
        } else if (format === "pdf")
          await write(await pdfBook(set, readMail, check, report, options));
        else
          await zip(
            set,
            format,
            readMail,
            rawMail,
            write,
            check,
            report,
            options,
          );
      },
      download,
      check,
      (n) => status(T("Escribiendo ", "Writing ") + size(n)),
    );
    status(
      T("Exportación preparada · ", "Export prepared · ") +
        N(set.length) +
        " · " +
        size(total),
    );
  });
}
document.addEventListener("keydown", (e) => {
  if (
    busy ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey ||
    document.querySelector("dialog[open]") ||
    !rows.length ||
    (e.target.matches("input,select,textarea") &&
      !e.target.matches("#list input[type=checkbox]"))
  )
    return;
  const arrow = e.key === "ArrowDown" || e.key === "ArrowUp";
  if (arrow && (e.target.closest("#reader,.grip") || e.shiftKey)) return;
  const k = arrow ? (e.key === "ArrowDown" ? "j" : "k") : e.key.toLowerCase();
  if (k === "/") {
    e.preventDefault();
    $("q").focus();
    return;
  }
  if (!hits.length) return;
  // Space on a focused message must not trigger its button click or scroll.
  // Other controls (including the checkbox itself) keep native Space behavior.
  const focusedRow = e.target.closest("#list .row");
  const space =
    e.key === " " && focusedRow && e.target.matches("button") && !e.shiftKey;
  if (space || (k === "x" && (focusedRow || current))) {
    const target =
      focusedRow || $("list").querySelector("button.active")?.closest(".row");
    if (!target) return;
    e.preventDefault();
    if (!e.repeat) {
      target.querySelector("input").click();
      target.scrollIntoView({ block: "nearest" });
    }
    return;
  }
  if (["j", "k"].includes(k)) {
    e.preventDefault();
    const old = focusedRow
      ? pg * 80 + Array.prototype.indexOf.call($("list").children, focusedRow)
      : current
        ? hits.indexOf(current)
        : -1;
    const i = Math.max(
      0,
      Math.min(
        hits.length - 1,
        Math.floor(old / 80) === pg ? old + (k === "j" ? 1 : -1) : pg * 80,
      ),
    );
    if (i === old && hits[i] === current && e.target.matches("#list button"))
      return;
    const page = Math.floor(i / 80);
    if (pg !== page) {
      pg = page;
      draw();
    }
    read(hits[i]);
    const active = $("list").querySelector(".active");
    active?.focus({ preventScroll: true });
    active?.scrollIntoView({ block: "nearest" });
  }
});
window.onbeforeunload = (e) => {
  if (excluded || busy || addressBook.pending()) {
    e.preventDefault();
    e.returnValue = true;
  }
};
$("searchBox").prepend(icon("search"));
document.addEventListener("click", (e) => {
  if (!e.target.closest("#bulk") || e.target.closest("#bulk button"))
    $("bulk").open = false;
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("bulk").open) {
    $("bulk").open = false;
    $("bulkLabel").focus();
  }
});
const addressBook = contacts(T, download);
panes(document.querySelector("main"), [$("folderGrip"), $("listGrip")]);
$("lang").value = "en";
$("lang").onchange();

function eraseIndexes() {
  ask(
    T("Borrar índices", "Erase indexes"),
    T(
      "Se borrarán los índices de esta aplicación en este navegador. Los archivos no cambian.",
      "Clears all indexes for this app in this browser storage area. Your files stay unchanged.",
    ),
    T("Borrar", "Erase"),
    () =>
      task(async () => {
        await forget();
        indexKey = "";
        status(T("Índices borrados", "Indexes erased"));
      }),
  );
}
