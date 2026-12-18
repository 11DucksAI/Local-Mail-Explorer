// Store proportions so a narrower screen never loses the reading pane.
export function panes(main, handles) {
  const key = "11ducks.localMail.panes.v1";
  const defaults = [0.2, 0.32];
  let prefs = defaults.slice(),
    values = [],
    limits = [];
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (
      Array.isArray(saved) &&
      saved.length === 2 &&
      saved.every((n) => Number.isFinite(n) && n > 0 && n < 1)
    )
      prefs = saved;
  } catch {}
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  function layout() {
    const w = main.clientWidth - 20;
    if (w < 850) return;
    const a = clamp(Math.round(prefs[0] * w), 150, w - 260 - 300);
    const b = clamp(Math.round(prefs[1] * w), 260, w - a - 300);
    values = [a, b];
    limits = [
      [150, w - b - 300],
      [260, w - a - 300],
    ];
    main.style.setProperty("--folders", a + "px");
    main.style.setProperty("--messages", b + "px");
    handles.forEach((h, i) => {
      h.setAttribute("aria-valuemin", limits[i][0]);
      h.setAttribute("aria-valuemax", limits[i][1]);
      h.setAttribute("aria-valuenow", values[i]);
      h.setAttribute("aria-valuetext", values[i] + " px");
    });
  }
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(prefs));
    } catch {}
  }
  handles.forEach((h, i) => {
    let drag = null;
    function change(v) {
      const w = main.clientWidth - 20;
      prefs = values.map((n) => n / w);
      prefs[i] = clamp(v, ...limits[i]) / w;
      layout();
    }
    function reset() {
      prefs = defaults.slice();
      layout();
      save();
    }
    h.onpointerdown = (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      h.focus({ preventScroll: true });
      h.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, v: values[i] };
      main.classList.add("adjusting");
    };
    h.onpointermove = (e) => {
      if (drag && h.hasPointerCapture(e.pointerId))
        change(drag.v + e.clientX - drag.x);
    };
    h.onlostpointercapture = () => {
      drag = null;
      main.classList.remove("adjusting");
      save();
    };
    h.ondblclick = reset;
    h.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        reset();
        return;
      }
      const step = e.shiftKey ? 48 : 12;
      const next = {
        ArrowLeft: values[i] - step,
        ArrowRight: values[i] + step,
        Home: limits[i]?.[0],
        End: limits[i]?.[1],
      }[e.key];
      if (typeof next === "number") {
        e.preventDefault();
        change(next);
        save();
      }
    };
  });
  new ResizeObserver(layout).observe(main);
  return layout;
}
export function pathParts(label) {
  const parts = label.split(" / ");
  while (
    parts.length &&
    /^(top of (outlook data file|personal folders|information store)|principio del archivo de datos de outlook|parte superior del archivo de datos de outlook)$/i.test(
      parts[0].trim(),
    )
  )
    parts.shift();
  return parts;
}
