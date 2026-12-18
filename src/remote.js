// Never copy a message's attributes onto a network-capable element.
export function destination(value) {
  try {
    const u = new URL(value.startsWith("//") ? "https:" + value : value);
    const h = u.hostname.replace(/\.+$/, "");
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.port ||
      !h.includes(".") ||
      h.includes(":") ||
      /^[\d.]+$/.test(h) ||
      /\.(localhost|local|internal|lan|home|arpa|onion)$/.test(h)
    )
      return null;
    return u;
  } catch {
    return null;
  }
}
export function remoteSlot(node, raw, state) {
  const u = destination(raw);
  const width = node.style.width;
  const slot = document.createElement("span");
  slot.textContent = node.alt;
  slot.className = "remoteSlot";
  node.replaceWith(slot);
  if (!u || /^(0|1|2)px$/.test(width) || state.slots.length >= 40) return;
  state.slots.push({ slot, url: u.href, host: u.hostname, width });
}
export function imageNotice(panel, box, state, T, reset) {
  panel.replaceChildren();
  panel.hidden = !state.remote;
  if (!state.remote) return;
  const slots = state.slots.filter(({ slot }) => box.contains(slot));
  const hosts = [...new Set(slots.map((s) => s.host))];
  const note = document.createElement("span");
  note.setAttribute("role", "status");
  panel.append(note);
  if (!slots.length) {
    note.textContent = T(
      "Imágenes externas bloqueadas. No hay imágenes HTTPS aptas para cargar.",
      "External images blocked. No eligible HTTPS pictures to load.",
    );
    return;
  }
  note.textContent = T(
    "Imágenes externas bloqueadas. Cargarlas puede revelar tu dirección IP y confirmar que abriste el correo. Solo hacelo si confiás en el remitente.",
    "External images blocked. Loading them can reveal your IP address and confirm you opened this email. Only load them if you trust the sender.",
  );
  const sources = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent =
    T("Servidores de imágenes", "Image hosts") + " (" + hosts.length + ")";
  sources.append(summary, document.createTextNode(hosts.join(" · ")));
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = T(
    "Cargar imágenes de este mensaje",
    "Load images for this message",
  );
  panel.append(sources, button);
  button.onclick = () => {
    if (!box.isConnected || !panel.isConnected) return;
    button.onclick = reset;
    button.textContent = T("Ocultar imágenes externas", "Hide external images");
    let loaded = 0,
      done = 0;
    note.textContent = T("Cargando imágenes…", "Loading images…");
    function finish(ok) {
      done++;
      if (ok) loaded++;
      note.textContent =
        T("Imágenes externas cargadas", "External images loaded") +
        " · " +
        loaded +
        " / " +
        slots.length +
        (done === slots.length && loaded < done
          ? T(". Algunas no están disponibles.", ". Some are unavailable.")
          : "");
    }
    for (const { slot, url, width } of slots) {
      const img = new Image();
      img.referrerPolicy = "no-referrer";
      img.alt = slot.textContent;
      img.style.width = width;
      img.decoding = "async";
      img.className = "externalPicture";
      let timer;
      function end(ok) {
        clearTimeout(timer);
        img.onload = img.onerror = null;
        if (!ok) {
          img.removeAttribute("src");
          img.replaceWith(slot);
        }
        finish(ok);
      }
      img.onload = () => end(true);
      img.onerror = () => end(false);
      timer = setTimeout(() => end(false), 15000);
      slot.replaceWith(img);
      img.src = url;
    }
  };
}
