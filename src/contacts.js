import { embedPhotos } from "./contact-photos.js";
import {
  linked,
  cardName,
  vcf,
  zipCards,
  readFolder,
  saveCopies,
} from "./contact-files.js";
import {
  extraFields,
  display,
  parseCSV,
  parseVCF,
  photoData,
} from "./vcard.js";
export function contacts(T, download) {
  const dlg = document.getElementById("book"),
    button = document.getElementById("contacts");
  let folder = null,
    archive = null,
    active,
    filename = "";
  const personal = makeBook([]);
  active = personal;
  function makeBook(cards) {
    return {
      cards,
      selected: new Set(cards),
      current: cards[0],
      dirty: new Set(),
      query: "",
      offset: 0,
    };
  }
  function switchBook(next) {
    if (active.working) return;
    active = next;
    open(next);
  }
  function label() {
    const n = archive?.cards.length || 0;
    button.textContent =
      T("Contactos", "Contacts") + (n ? " (" + n.toLocaleString() + ")" : "");
    const entry = document.getElementById("peopleEntry");
    entry.querySelector("b").textContent = T("Contactos", "Contacts");
    entry.querySelector("small").textContent = T(
      "Importá VCF o CSV, editá datos y exportá vCards.",
      "Import VCF or CSV, edit details and export vCards.",
    );
    entry.onclick = () => switchBook(active);
    const found = document.getElementById("foundContacts");
    document.getElementById("outlookActions").hidden = found.hidden = !n;
    const quick = document.getElementById("exportContacts");
    quick.textContent = T("Exportar contactos", "Export contacts");
    quick.onclick = () => {
      if (archive && !active.working) {
        active = archive;
        open(archive, true);
      }
    };
    found.textContent =
      T("Ver contactos de Outlook", "View Outlook contacts") +
      " · " +
      n.toLocaleString();
    found.onclick = () => switchBook(archive);
  }
  button.onclick = () => switchBook(active);
  dlg.oncancel = (e) => {
    if (active.working) e.preventDefault();
  };
  return {
    label,
    has: () => !!archive,
    dirty: () => !!archive?.dirty.size,
    pending: () =>
      active.working ||
      personal.dirty.size ||
      folder?.dirty.size ||
      archive?.dirty.size,
    replace(records, name) {
      dlg.replaceChildren();
      filename = name;
      archive = records.length ? makeBook(records) : null;
      active = archive || folder || personal;
      label();
    },
    open: () => switchBook(active),
  };
  function el(parent, tag, text = "", fn) {
    const x = document.createElement(tag);
    x.textContent = text;
    parent.append(x);
    if (fn) x.onclick = fn;
    return x;
  }
  function open(book, quick = false) {
    const { cards, dirty } = book;
    const selected = quick ? new Set(cards) : book.selected;
    dlg.classList.toggle("quickExport", quick);
    const fromArchive = book === archive;
    const initials = (c) =>
      display(c)
        .split(/\s+/)
        .slice(0, 2)
        .map((s) => Array.from(s)[0] || "")
        .join("")
        .toUpperCase() || "+";

    dlg.replaceChildren();
    const top = el(dlg, "div");
    top.className = "bar";
    const heading = el(top, "h2", T("Contactos", "Contacts"));
    heading.id = "bookTitle";
    const close = el(top, "button", T("Cerrar", "Close"), () => dlg.close());
    top.classList.add("bookTop");
    close.title = T("Cerrar", "Close");
    const source = el(dlg, "div");
    source.className = "sourceLine";
    if (archive || folder) {
      const group = el(source, "div");
      group.className = "sources";
      group.hidden = quick;
      for (const [key, txt] of [
        ...(archive ? [[archive, "Outlook · " + archive.cards.length]] : []),
        ...(folder
          ? [[folder, T("Carpeta", "Folder") + " · " + folder.cards.length]]
          : []),
        [personal, T("Mis contactos", "My contacts")],
      ]) {
        const b = el(group, "button", txt, () => switchBook(key));
        b.setAttribute("aria-pressed", String(book === key));
      }
      if (book === folder)
        el(
          source,
          "small",
          book.folderName +
            (!book.dir ? T(" · Solo lectura", " · Read only") : ""),
        );
      if (fromArchive) {
        const partial = cards.filter((c) => c.partial).length;
        el(
          source,
          "small",
          filename +
            (partial ? T(" · Parciales: ", " · Partial: ") + partial : ""),
        );
      }
    }
    const hero = el(dlg, "div");
    hero.className = "bookHero";
    const mark = el(hero, "div");
    mark.innerHTML = document
      .getElementById("peopleEntry")
      .querySelector("svg").outerHTML;
    el(
      hero,
      "h3",
      T(
        "Tu agenda, en tu computadora.",
        "Your address book, on your computer.",
      ),
    );
    el(
      hero,
      "p",
      T(
        "Abrí una carpeta de vCards o importá un CSV de Google. Agregá fotos y guardá los contactos juntos o por separado en VCF.",
        "Open a folder of vCards or import a Google CSV. Add photos and save contacts together or separately as VCF files.",
      ),
    );
    const bar = el(dlg, "div");
    bar.className = "bar";
    const input = el(bar, "input");
    input.type = "file";
    input.accept = ".vcf,.csv";
    input.multiple = true;
    input.hidden = true;
    input.id = "bookFile";
    const add = el(
      bar,
      "button",
      T("Importar VCF o CSV", "Import VCF or CSV"),
      () => input.click(),
    );
    const create = el(bar, "button", T("Nuevo contacto", "New contact"), () => {
      book.current = {};
      cards.unshift(book.current);
      dirty.add(book.current);
      selected.add(book.current);
      search.value = book.query = "";
      book.offset = 0;
      draw();
      message.textContent = "";
      edit();
      editor.querySelector("input:not([hidden])").focus();
    });
    const openPst = el(
      dlg,
      "button",
      T(
        "¿Contactos de Outlook? Abrí un PST u OST",
        "Outlook contacts? Open a PST or OST",
      ),
      () => {
        dlg.close();
        document.getElementById("file").click();
      },
    );
    openPst.className = "bookPst";
    const native = typeof window.showDirectoryPicker === "function";
    const pickFiles = el(bar, "input");
    pickFiles.type = "file";
    pickFiles.multiple = true;
    pickFiles.setAttribute("webkitdirectory", "");
    pickFiles.hidden = true;
    pickFiles.id = "vcfDirectory";
    async function openFolder(files) {
      if (
        folder?.dirty.size &&
        !confirm(
          T(
            "¿Descartar los cambios sin guardar de la carpeta abierta?",
            "Discard unsaved edits in the open folder?",
          ),
        )
      )
        return;
      setBusy(true);
      try {
        const dir = files
          ? null
          : await window.showDirectoryPicker({ mode: "read", id: "contacts" });
        const result = await readFolder(
          dir,
          files,
          (n) =>
            (message.textContent =
              T("Leyendo archivos · ", "Reading files · ") + n),
        );
        folder = makeBook(result.cards);
        folder.dir = dir;
        folder.folderName =
          dir?.name || files?.[0]?.webkitRelativePath.split("/")[0] || "VCF";
        folder.notice =
          T("Contactos encontrados · ", "Contacts found · ") +
          result.cards.length +
          (result.skipped
            ? T(" · Archivos omitidos · ", " · Files skipped · ") +
              result.skipped
            : "");
        setBusy(false);
        switchBook(folder);
      } catch (e) {
        message.textContent =
          e.name === "AbortError"
            ? ""
            : T(
                "No se pudo abrir la carpeta. Probá importar los VCF.",
                "Could not open folder. Try importing the VCF files.",
              );
      } finally {
        setBusy(false);
      }
    }
    pickFiles.onchange = () => {
      const files = [...pickFiles.files];
      pickFiles.value = "";
      if (files.length) openFolder(files);
    };
    const browse = el(bar, "button", T("Abrir carpeta", "Open folder"), () =>
      native ? openFolder() : pickFiles.click(),
    );
    browse.id = "openFolder";
    browse.hidden = quick;
    const format = el(bar, "select");
    format.id = "contactFormat";
    format.setAttribute(
      "aria-label",
      T("Formato de exportación", "Contact export format"),
    );
    format.add(new Option(T("Un VCF combinado", "One combined VCF"), "one"));
    if (native)
      format.add(
        new Option(
          T("Un VCF por persona · carpeta", "Separate VCFs · folder"),
          "folder",
        ),
      );
    format.add(
      new Option(T("Un VCF por persona · ZIP", "Separate VCFs · ZIP"), "zip"),
    );
    format.onchange = totals;
    const save = el(bar, "button", "", () =>
      persist([...selected], format.value),
    );
    async function persist(items, mode) {
      if (!items.length || book.working) return;
      if (items.some((c) => !display(c).trim())) {
        message.textContent = T(
          "Agregá un nombre, teléfono o correo a cada contacto.",
          "Give each contact a name, phone or email.",
        );
        return;
      }
      const c = items[0];
      let completed = 0;
      const tick = (n) => {
        completed = n;
        message.textContent =
          T("Preparando · ", "Preparing · ") + n + " / " + items.length;
      };
      setBusy(true);
      try {
        if (mode === "folder" || (mode === "single" && native)) {
          const dir =
            mode === "single" && book.dir
              ? book.dir
              : await window.showDirectoryPicker({
                  mode: "readwrite",
                  id: "contacts",
                });
          if (
            dir.requestPermission &&
            (await dir.requestPermission({ mode: "readwrite" })) !== "granted"
          )
            throw Error("permission");
          await saveCopies(
            dir,
            items,
            (n) => {
              tick(n);

              dirty.delete(items[n - 1]);
            },
            mode === "single" || book === personal,
          );
          message.textContent =
            T("Guardado en ", "Saved in ") +
            dir.name +
            " · " +
            (mode === "single"
              ? linked(c).name
              : items.length + T(" archivos VCF nuevos", " new VCF files"));
        } else {
          const zipped = mode === "zip";
          const data = zipped ? await zipCards(items, tick) : vcf(items);
          download(
            data,
            zipped
              ? "Contacts-" + items.length + ".zip"
              : items.length === 1
                ? cardName(c)
                : "Contacts-" + items.length + ".vcf",
          );
          message.textContent =
            T(
              "Descarga preparada. Verificá el archivo.",
              "Download prepared. Check the saved file.",
            ) +
            " · " +
            Math.ceil(data.size / 1024) +
            " KiB";
          if (items.some((item) => dirty.has(item))) {
            el(
              message,
              "button",
              T("Confirmar descarga", "Confirm download"),
              () => {
                for (const item of items) dirty.delete(item);
                message.textContent = T(
                  "Descarga confirmada",
                  "Download confirmed",
                );
                draw();
              },
            );
          }
        }
      } catch (e) {
        message.textContent =
          e.name === "AbortError"
            ? T("Cancelado", "Canceled")
            : e.message === "changed"
              ? T(
                  "El archivo cambió fuera de la app. No se reemplazó. Exportá una copia.",
                  "File changed outside the app. It was not replaced. Export a copy.",
                )
              : T(
                  "No se pudo completar. Archivos verificados · ",
                  "Could not finish. Files verified · ",
                ) +
                (mode === "folder" ? completed : 0) +
                T(
                  ". Revisá los permisos o usá ZIP.",
                  ". Check permissions or use ZIP.",
                );
      } finally {
        setBusy(false);
        draw();
        if (mode === "single") edit();
      }
    }
    save.className = "main";
    bar.classList.add("bookTools");
    if (fromArchive) {
      add.hidden = create.hidden = true;
    }
    const foot = el(
      dlg,
      "small",
      T("Guardá los cambios antes de salir.", "Save edits before leaving."),
    );
    foot.className = "bookFoot";

    const tip = el(dlg, "div");
    tip.className = "photoTip";
    const coverage = el(tip, "strong");
    coverage.setAttribute("aria-live", "polite");
    let fetching = null;
    const embed = el(tip, "button", "", async () => {
      if (fetching) {
        fetching.abort();
        return;
      }
      if (book.working) return;
      const items = [...selected].filter(hasLink);
      if (
        !items.length ||
        !confirm(
          T(
            "¿Intentar incluir las fotos en los VCF? Los sitios de las imágenes verán tu dirección IP y podrían registrar la solicitud. Continuá solo si confiás en el origen.",
            "Try to embed linked photos in the VCFs? Image hosts will see your IP address and may track the request. Continue only if you trust the source.",
          ),
        )
      )
        return;
      fetching = new AbortController();
      setBusy(true);
      const progress = (n) =>
        (message.textContent =
          T("Descargando fotos · ", "Downloading photos · ") +
          n +
          " / " +
          items.length);
      progress(0);
      try {
        const { done, failed, skipped } = await embedPhotos(
          items,
          dirty,
          fetching.signal,
          progress,
        );
        message.textContent =
          T("Fotos agregadas · ", "Photos added · ") +
          done +
          T(" · Fallidas · ", " · Failed · ") +
          failed +
          (skipped ? T(" · Omitidas · ", " · Skipped · ") + skipped : "") +
          (done
            ? T(
                " · Guardá o exportá para conservarlas.",
                " · Save or export to keep them.",
              )
            : "");
      } finally {
        fetching = null;
        setBusy(false);
        draw();
        if (!quick) edit();
      }
    });
    embed.id = "embedPhotos";
    function hasLink(c) {
      return !c.photo && /^https?:\/\//i.test(c.photoLink || "");
    }
    const why = el(tip, "details");
    el(why, "summary", T("¿Por qué VCF y no CSV?", "Why VCF instead of CSV?"));
    el(
      why,
      "p",
      T(
        "Un CSV de Google puede incluir enlaces a fotos. Si volvés a CSV, las imágenes quedan afuera. Elegí Incluir fotos de enlaces para intentar descargarlas. Los enlaces privados, vencidos o bloqueados pueden fallar. También podés agregar fotos manualmente.",
        "A Google CSV can include photo links. Converting back to CSV leaves the pictures out. Choose Embed linked photos to try downloading them before export. Private, expired or blocked links may fail. You can also add photos manually.",
      ),
    );
    el(
      why,
      "p",
      T(
        "Cada foto se guarda dentro del contacto en el campo PHOTO de vCard 3.0, codificada en Base64. Se puede ver sin conexión, sin cuenta de correo ni URL. Base64 no cifra la foto. Compartí el archivo solo con personas de confianza.",
        "Each photo is stored inside its vCard 3.0 PHOTO field using Base64. It travels with the contact and works offline without an email account or image URL. Base64 isn’t encryption. Share the file only with people you trust.",
      ),
    );
    el(
      why,
      "p",
      T(
        "Un VCF combinado es práctico para importar todo junto. Para editar contactos por separado, guardá un VCF por persona o descomprimí el ZIP. Algunas aplicaciones omiten fotos o campos personalizados. Probá con un contacto antes de importar todos.",
        "Use one combined VCF for a single import. For individual edits, save one VCF per person or unpack the ZIP. Some apps skip photos or custom fields. Test one contact in the destination app before importing the whole list.",
      ),
    );
    const message = el(dlg, "div");
    message.setAttribute("role", "status");
    message.textContent = book.notice || "";
    book.notice = "";
    const grid = el(dlg, "div");
    grid.className = "bookGrid";
    dlg.append(foot);
    const left = el(grid, "div"),
      editor = el(grid, "div");
    editor.className = "bookEditor";
    const search = el(left, "input");
    search.type = "search";
    search.placeholder = T("Buscar contactos", "Search contacts");
    search.setAttribute("aria-label", search.placeholder);
    search.value = book.query;
    search.oninput = () => {
      book.query = search.value;
      book.offset = 0;
      draw();
    };
    const actions = el(left, "div");
    actions.className = "bar";
    const all = el(
      actions,
      "button",
      T("Marcar resultados", "Select results"),
      () => {
        for (const c of matches()) selected.add(c);
        draw();
      },
    );
    el(actions, "button", T("Desmarcar", "Deselect all"), () => {
      selected.clear();
      draw();
    });
    const list = el(left, "div");
    list.className = "bookList";
    const pages = el(left, "div");
    pages.className = "bar";
    function matches() {
      return book.query
        ? cards.filter((c) =>
            [display(c), c.first, c.last, c.email, c.phone, c.org]
              .join(" ")
              .toLowerCase()
              .includes(book.query.toLowerCase()),
          )
        : cards;
    }
    function totals() {
      let photos = 0,
        links = 0;
      for (const card of selected)
        if (card.photo) photos++;
        else if (hasLink(card)) links++;
      embed.hidden = !links && !fetching;
      embed.disabled = book.working && !fetching;
      embed.textContent = fetching
        ? T("Cancelar", "Cancel")
        : T("Incluir fotos de enlaces", "Embed linked photos") +
          " (" +
          links +
          ")";
      coverage.textContent = selected.size
        ? T(
            "Fotos que se incluirán en el VCF · ",
            "Photos to embed in VCF · ",
          ) +
          photos +
          " / " +
          selected.size +
          (!photos && book.fromCSV
            ? T(" · El CSV no incluye fotos", " · CSV carries no photos")
            : "")
        : T("Marcá contactos para exportar", "Select contacts to export");
      tip.hidden = !cards.length;

      foot.textContent =
        (dirty.size ? dirty.size + T(" sin guardar · ", " unsaved · ") : "") +
        T(
          "Siempre se guardan copias. Se exportan los contactos marcados.",
          "Saves always create copies. Export includes checked contacts.",
        );
      const state = editor.querySelector(".saveState");
      if (state && book.current)
        state.textContent =
          (dirty.has(book.current) ? T("Sin guardar · ", "Unsaved · ") : "") +
          (linked(book.current)?.name || T("En esta pestaña", "In this tab"));

      save.disabled = book.working || !selected.size;
      save.textContent =
        (format.value === "folder"
          ? T("Guardar copias", "Save copies")
          : format.value === "zip"
            ? T("Exportar ZIP", "Export ZIP")
            : T("Exportar VCF", "Export VCF")) +
        " (" +
        selected.size +
        ")";
    }
    function draw() {
      const empty = !cards.length;
      dlg.classList.toggle("bookEmpty", empty);
      hero.hidden = openPst.hidden = !empty;
      grid.hidden = save.hidden = format.hidden = empty;
      add.classList.toggle("main", empty);
      if (fromArchive)
        heading.textContent = T("Contactos de Outlook", "Outlook contacts");
      totals();
      if (quick) {
        heading.textContent = T(
          "Exportar contactos de Outlook",
          "Export Outlook contacts",
        );
        foot.textContent = T(
          "Se exportan todos los contactos detectados con los cambios de esta sesión. El archivo original no cambia.",
          "Exports all detected contacts with your current edits. The archive stays unchanged.",
        );
        grid.hidden = true;
        return;
      }
      const hits = matches();
      all.disabled = !hits.length;
      list.replaceChildren();
      pages.replaceChildren();
      if (!hits.length)
        el(
          list,
          "p",
          cards.length
            ? T("Sin resultados", "No results")
            : T(
                "Importá contactos o creá uno.",
                "Import contacts or create one.",
              ),
        );
      if (book.offset >= hits.length) book.offset = 0;
      for (const c of hits.slice(book.offset, book.offset + 50)) {
        const row = el(list, "div"),
          check = el(row, "input"),
          b = el(row, "button");
        check.type = "checkbox";
        check.checked = selected.has(c);
        check.setAttribute(
          "aria-label",
          T("Marcar ", "Select ") + (display(c) || "—"),
        );
        check.onchange = () => {
          if (check.checked) selected.add(c);
          else selected.delete(c);
          totals();
        };
        b.setAttribute("aria-current", String(c === book.current));
        if (c.photo) {
          const img = el(b, "img");
          img.alt = "";
          img.src = c.photo;
        } else el(b, "span", initials(c)).className = "initials";
        const detail = el(b, "span");
        detail.className = "bookPerson";
        el(
          detail,
          "b",
          (dirty.has(c) ? "• " : "") +
            (display(c) || T("Sin nombre", "Unnamed")),
        );
        el(detail, "small", c.email || c.phone || c.org || c.path || "");
        b.onclick = () => {
          book.current = c;
          draw();
          edit();
        };
      }
      if (hits.length > 50)
        el(pages, "button", "‹", () => {
          book.offset -= 50;
          draw();
          list.scrollTop = 0;
        }).disabled = !book.offset;
      el(
        pages,
        "small",
        (hits.length ? book.offset + 1 : 0) +
          "–" +
          Math.min(hits.length, book.offset + 50) +
          " / " +
          hits.length,
      );
      if (hits.length > 50)
        el(pages, "button", "›", () => {
          book.offset += 50;
          draw();
          list.scrollTop = 0;
        }).disabled = book.offset + 50 >= hits.length;
    }
    function changed(c) {
      dirty.add(c);
      selected.add(c);
      message.textContent = "";
      const title = editor.querySelector(".identity h3");
      if (title)
        title.textContent = display(c) || T("Nuevo contacto", "New contact");
      const avatar = editor.querySelector(".initials");
      if (avatar) avatar.textContent = initials(c);
      draw();
    }
    function edit() {
      editor.replaceChildren();
      editor.scrollTop = 0;
      const c = book.current;
      if (!c) return;
      const filebar = el(editor, "div");
      filebar.className = "fileBar";
      const state = el(filebar, "small");
      state.className = "saveState";
      const link = linked(c);
      const single = el(
        filebar,
        "button",
        !native
          ? T("Descargar contacto", "Download contact")
          : link
            ? T("Guardar copia", "Save a copy")
            : T("Guardar contacto", "Save contact"),
        () => persist([c], "single"),
      );
      single.id = "saveContact";
      totals();
      if (link && native)
        el(
          editor,
          "small",
          T(
            "Se creará un archivo nuevo para conservar el original.",
            "Saving creates a separate file to preserve the original.",
          ),
        );
      const photo = el(editor, "div");
      photo.className = "bar";
      if (c.photo) {
        const im = el(photo, "img");
        im.src = c.photo;
        im.alt = T("Foto del contacto", "Contact photo");
        el(
          photo,
          "small",
          Math.ceil((c.photo.split(",")[1].length * 0.75) / 1024) + " KiB",
        );
      } else el(photo, "span", initials(c)).className = "initials";
      const identity = el(photo, "div");
      identity.className = "identity";
      el(identity, "h3", display(c) || T("Nuevo contacto", "New contact"));
      if (fromArchive) el(identity, "small", c.path);
      const pick = el(photo, "input");
      pick.type = "file";
      pick.hidden = true;
      pick.accept = "image/jpeg,image/png,image/webp";
      pick.id = "portrait";
      el(
        photo,
        "button",
        c.photo
          ? T("Cambiar foto", "Replace photo")
          : T("Agregar foto", "Add photo"),
        () => pick.click(),
      );
      if (c.photo)
        el(photo, "button", T("Quitar foto", "Remove photo"), () => {
          delete c.photo;
          changed(c);
          edit();
        });
      pick.onchange = async () => {
        const file = pick.files[0];
        if (!file) return;
        setBusy(true);
        try {
          c.photo = await photoData(file);
          changed(c);
          edit();
        } catch {
          message.textContent = T(
            "Elegí un JPG, PNG o WebP de hasta 16 MiB.",
            "Choose a valid JPG, PNG or WebP up to 16 MiB.",
          );
        } finally {
          setBusy(false);
          pick.value = "";
        }
      };
      el(
        editor,
        "small",
        T(
          "Fotos nuevas · JPEG de hasta 512 px y menos de 96 KiB",
          "New photos · JPEG up to 512 px and under 96 KiB",
        ),
      );
      const fields = el(editor, "div");
      fields.className = "bookFields";
      for (const [key, label] of [
        ["first", T("Nombre", "First name")],
        ["last", T("Apellido", "Last name")],
        [
          "name",
          T("Nombre para mostrar (opcional)", "Display name (optional)"),
        ],
        ["email", T("Correo", "Email")],
        ["phone", T("Teléfono", "Phone")],
        ["org", T("Empresa", "Company")],
        ["title", T("Cargo", "Job title")],
        ["notes", T("Notas", "Notes")],
      ]) {
        const l = el(fields, "label", label),
          field = el(l, key === "notes" ? "textarea" : "input");
        field.value = c[key] || "";
        field.id = "contact-" + key;
        field.autocomplete = "off";
        field.oninput = () => {
          c[key] = field.value;
          changed(c);
        };
      }
      const details = el(editor, "details");
      el(
        details,
        "summary",
        T("Más datos personales y profesionales", "More name and work details"),
      );
      const more = el(details, "div");
      more.className = "bookFields";
      for (const [k, label] of [
        ["prefix", T("Prefijo", "Prefix")],
        ["middle", T("Segundo nombre", "Middle name")],
        ["suffix", T("Sufijo", "Suffix")],
        ["department", T("Departamento", "Department")],
      ]) {
        const f = el(el(more, "label", label), "input");
        f.value = c[k] || "";
        f.oninput = () => {
          c[k] = f.value;
          changed(c);
        };
      }
      c.headers ??= {};
      for (const [key, tag, label] of [
        ["phone", "TEL", T("Tipo de teléfono", "Phone type")],
        ["email", "EMAIL", T("Tipo de correo", "Email type")],
      ]) {
        const sel = el(el(more, "label", label), "select");
        const orig = c.headers[key] || tag;
        sel.add(
          new Option(
            orig
              .split(";")
              .slice(1)
              .join(" ")
              .replace(/^TYPE=/i, "") || T("Otro", "Other"),
            "",
          ),
        );
        for (const [v, l] of [
          ["HOME", T("Casa", "Home")],
          ["WORK", T("Trabajo", "Work")],
          ["CELL", T("Móvil", "Mobile")],
          ["FAX", "Fax"],
        ]) {
          if (key === "phone" || ["WORK", "HOME"].includes(v))
            sel.add(new Option(l, v));
        }
        sel.onchange = () => {
          c.headers[key] = sel.value
            ? orig.split(";")[0] +
              ";TYPE=" +
              sel.value +
              (key === "email" ? ",INTERNET" : "")
            : orig;
          changed(c);
        };
      }
      extraFields(c, editor, el, changed, T);
    }
    function setBusy(v) {
      book.working = v;
      grid.inert = bar.inert = v;
      openPst.disabled = close.disabled = add.disabled = create.disabled = v;
      source.inert = v;
      totals();
    }
    input.onchange = async () => {
      const files = [...input.files];
      input.value = "";
      if (!files.length) return;
      setBusy(true);
      try {
        if (files.reduce((sum, f) => sum + f.size, 0) > 32 * 1024 ** 2)
          throw Error();
        const incoming = [];
        for (const file of files) {
          const text = await file.text();
          incoming.push(
            ...(/\.csv$/i.test(file.name) ? parseCSV(text) : parseVCF(text)),
          );
        }
        const valid = incoming.filter((c) => !c.invalid);
        if (!valid.length) throw Error();
        book.fromCSV ||= files.some((f) => /\.csv$/i.test(f.name));
        book.current = valid[0];
        cards.push(...valid);
        selected.clear();
        for (const c of valid) selected.add(c);
        search.value = book.query = "";
        book.offset = Math.floor(cards.indexOf(book.current) / 50) * 50;
        message.textContent =
          T("Importados y marcados", "Imported and selected") +
          " · " +
          valid.length +
          T(" · Omitidos", " · Skipped") +
          " · " +
          (incoming.length - valid.length) +
          T(" · Parciales", " · Partial") +
          " · " +
          valid.filter((c) => c.partial).length;
        draw();
        edit();
      } catch {
        message.textContent = T(
          "Revisá el formato. Usá VCF 3.0/4.0 o CSV de Google en UTF-8, hasta 32 MiB por lote.",
          "Check the format. Use UTF-8 vCard 3.0/4.0 or Google CSV, up to 32 MiB per batch.",
        );
      } finally {
        setBusy(false);
      }
    };
    draw();
    if (!quick) edit();
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
  }
}
