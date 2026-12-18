// Takeout labels can be quoted when a name contains a comma.
export function labelNames(text) {
  const names = new Set();
  let field = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' && quoted && text[i + 1] === '"') {
      field += '"';
      i++;
    } else if (ch === '"' && (quoted || !field.trim())) quoted = !quoted;
    else if (ch === "," && !quoted) {
      if (field.trim()) names.add(field.trim());
      field = "";
    } else field += ch;
  }
  if (field.trim()) names.add(field.trim());
  return [...names];
}

export function labelFolders(counts, rows) {
  if (![...counts.keys()].some((k) => k.includes("/"))) return null;
  const tree = [],
    nodes = new Map();
  for (const [key, direct] of counts) {
    let parts = key.split("/");
    if (parts.length > 64 || parts.some((s) => !s.trim())) parts = [key];
    let parent = null;
    for (const name of parts) {
      const id = parent ? parent.id + "/" + name : name;
      let n = nodes.get(id);
      if (!n) {
        n = {
          id,
          name,
          parent,
          children: [],
          direct: 0,
          total: 0,
          path: parent ? parent.path + " › " + name : name,
          last: -1,
        };
        nodes.set(id, n);
        (parent?.children || tree).push(n);
      }
      parent = n;
    }
    parent.direct = direct;
  }
  // Each message contributes at most once to any ancestor.
  for (const [i, row] of rows.entries()) {
    for (const key of row.tags) {
      for (let n = nodes.get(key); n && n.last !== i; n = n.parent) {
        n.last = i;
        n.total++;
      }
    }
  }
  const collator = new Intl.Collator(undefined, {
    numeric: true,
    sensitivity: "base",
  });
  const sort = (a, b) => collator.compare(a.name, b.name);
  for (const n of nodes.values()) n.children.sort(sort);
  const priority = (n) =>
    /^(inbox|recibidos|bandeja de entrada)$/i.test(n.name) ? 0 : 1;
  tree.sort((a, b) => priority(a) - priority(b) || sort(a, b));
  return { tree, nodes, labels: true, expanded: new Set(), include: false };
}
export function includesChildren(state, id) {
  return state.include || (state.labels && !state.nodes.get(id)?.direct);
}
// Stable per-archive keys distinguish identically named folders and names containing slashes.
export function outlookFolders(records, rows) {
  if (!records.length) return null;
  const nodes = new Map(),
    roots = [];
  for (const { id, parent, name } of records) {
    const item = {
      id,
      name,
      parent: nodes.get(parent),
      children: [],
      direct: 0,
      total: 0,
    };
    nodes.set(id, item);
    (item.parent?.children || roots).push(item);
  }
  for (const row of rows) {
    const item = nodes.get(row.ref.folderId);
    if (!item) return null;
    item.direct++;
  }
  const compare = new Intl.Collator(undefined, {
    numeric: true,
    sensitivity: "base",
  });
  for (const item of [...nodes.values()].reverse()) {
    item.total += item.direct;
    if (item.parent) item.parent.total += item.total;
    item.children.sort((a, b) => compare.compare(a.name, b.name));
  }
  // Suppress empty Outlook container levels, never a folder with its own messages.
  function visible(list, parent) {
    return list
      .flatMap((item) => {
        if (
          !parent &&
          !item.direct &&
          /^(?:Top of (?:Outlook Data File|Personal Folders|Information Store)|Principio del archivo de datos de Outlook|Parte superior del archivo de datos de Outlook|Root - Mailbox|IPM_SUBTREE)$/i.test(
            item.name.trim(),
          )
        )
          return visible(item.children, null);
        item.parent = parent;
        item.path = parent ? parent.path + " › " + item.name : item.name;
        item.children = visible(item.children, item);
        return [item];
      })
      .sort((a, b) => compare.compare(a.name, b.name));
  }
  const root = roots[0];
  const tree = visible(root.direct ? roots : root.children, null);
  return { tree, nodes, expanded: new Set(), include: false, empty: false };
}
export function folderSet(state, id) {
  if (!state || !id) return null;
  const keys = new Set([id]);
  if (includesChildren(state, id))
    for (const key of keys)
      for (const child of state.nodes.get(key).children) keys.add(child.id);
  return keys;
}
export function renderFolders(nav, state, selected, select, refresh, item, T) {
  const options = document.createElement("div");
  options.className = "folderOptions";
  nav.append(options);
  for (const [key, label] of [
    ["include", T("Incluir subcarpetas", "Include subfolders")],
    ["empty", T("Mostrar carpetas vacías", "Show empty folders")],
  ]) {
    if (state.labels && key === "empty") continue;
    const l = document.createElement("label"),
      c = document.createElement("input");
    c.type = "checkbox";
    c.checked = state[key];
    c.id = "tree-" + key;
    l.append(c, label);
    options.append(l);
    c.onchange = () => {
      state[key] = c.checked;
      if (key === "include" && selected) refresh();
      else render();
      document.getElementById(c.id)?.focus({ preventScroll: true });
    };
  }
  const container = document.createElement("div");
  nav.append(container);
  container.className = "folderTree";
  const show = (n) =>
    state.empty || n.total || n.id === selected || activeParents.has(n.id);
  const activeParents = new Set();
  for (
    let parent = state.nodes.get(selected)?.parent;
    parent;
    parent = parent.parent
  )
    activeParents.add(parent.id);
  function render() {
    container.replaceChildren();
    const pending = state.tree.map((n) => [n, 0]).reverse();
    while (pending.length) {
      const [n, depth] = pending.pop();
      if (!show(n)) continue;
      const line = document.createElement("div");
      line.className = "treeRow";
      line.dataset.key = n.id;
      line.style.setProperty("--depth", Math.min(depth, 10));
      const branch = n.children.some(show),
        expanded = state.expanded.has(n.id);
      if (branch) {
        const toggle = document.createElement("button");
        toggle.className = "branch";
        toggle.textContent = expanded ? "−" : "+";
        toggle.setAttribute("aria-expanded", String(expanded));
        toggle.title =
          (expanded ? T("Contraer ", "Collapse ") : T("Expandir ", "Expand ")) +
          n.name;
        toggle.setAttribute("aria-label", toggle.title);
        toggle.onclick = () => {
          if (expanded) state.expanded.delete(n.id);
          else state.expanded.add(n.id);
          render();
          container
            .querySelector(
              '[data-key="' + CSS.escape(String(n.id)) + '"] .branch',
            )
            ?.focus({ preventScroll: true });
        };
        line.append(toggle);
        if (expanded)
          for (let i = n.children.length - 1; i >= 0; i--)
            pending.push([n.children[i], depth + 1]);
      }
      const b = item(
        n.id,
        n.name,
        includesChildren(state, n.id) ? n.total : n.direct,
        () => {
          if (branch) state.expanded.add(n.id);
          select(n.id);
          nav
            .querySelector(
              '[data-key="' + CSS.escape(String(n.id)) + '"] .folderName',
            )
            ?.focus({ preventScroll: true });
        },
        selected === n.id,
        "folder",
        line,
      );
      b.title = n.path;
      if (state.labels)
        b.setAttribute(
          "aria-label",
          n.path + " · " + b.lastElementChild.textContent,
        );
      if (state.labels && !n.direct)
        b.title += T(" (incluye subcarpetas)", " (includes subfolders)");
      b.classList.add("folderName");
      if (!branch) line.classList.add("leaf");
      if (!expanded && activeParents.has(n.id))
        line.classList.add("containsCurrent");
      container.append(line);
    }
  }
  render();
}
