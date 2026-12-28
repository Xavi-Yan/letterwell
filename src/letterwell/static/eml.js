// Keep file bytes and all MIME parsing off the main thread. Termination also
// discards the parser's attachment buffers, including on failure and cancel.
export async function parseEmail(file, signal) {
  if (!file || !/\.eml$/i.test(file.name)) throw new Error("emlFile");
  if (file.size > 2 * 1024 * 1024) throw new Error("emlSize");
  const worker = new Worker(new URL("./eml-worker.js", import.meta.url), {
    type: "module",
  });
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error("emlTimeout")), 5000);
      signal?.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      });
      worker.onmessage = ({ data }) =>
        data.error ? reject(new Error(data.error)) : resolve(data);
      worker.onerror = () => reject(new Error("emlInvalid"));
      worker.postMessage(file);
    });
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}

export function setupEmailImport(field, { begin, finish, cancel, failed }) {
  const $ = (id) => document.getElementById(id);
  const zone = document.querySelector(".reply-context");
  const picker = $("eml-file");
  const open = $("eml-open");
  const preview = $("eml-preview");
  const body = $("eml-text");
  const use = $("eml-use");
  let controller;
  let revision;

  function count() {
    const size = body.value.length;
    const max = field.maxLength;
    const locale = $("locale").value;
    $("eml-count").textContent =
      `${size.toLocaleString(locale)} / ${max.toLocaleString(locale)}`;
    $("eml-long").hidden = size <= max;
    use.disabled = size > max || !body.value.trim();
  }

  function clear() {
    controller?.abort();
    controller = null;
    revision = null;
    body.value = "";
    $("eml-from").textContent = "";
    $("eml-subject").textContent = "";
    preview.hidden = true;
  }

  function render(blocked) {
    open.disabled = blocked;
    open.hidden = Boolean(controller);
    $("eml-panel").hidden = !controller;
    $("eml-reading").hidden = !preview.hidden;
    count();
  }

  async function load(files) {
    if (open.disabled) return;
    const file = files.length === 1 ? files[0] : null;
    picker.value = "";
    controller = new AbortController();
    const { signal } = controller;
    revision = begin();
    $("eml-cancel").focus();
    try {
      const result = await parseEmail(file, signal);
      if (signal.aborted) return;
      $("eml-from").textContent = result.from || "—";
      $("eml-subject").textContent = result.subject || "—";
      body.value = result.text;
      preview.hidden = false;
      render(true);
      body.setSelectionRange(0, 0);
      body.focus();
    } catch (err) {
      if (signal.aborted) return;
      failed(
        ["emlSize", "emlFile", "emlTimeout", "emlHtml"].includes(err.message)
          ? err.message
          : "emlInvalid",
      );
    }
  }

  open.addEventListener("click", () => picker.click());
  picker.addEventListener("change", () => load(picker.files));
  body.addEventListener("input", count);
  $("eml-cancel").addEventListener("click", () => {
    cancel();
    open.focus();
  });
  use.addEventListener("click", () => finish(body.value, revision));
  zone.addEventListener("dragover", (event) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = open.disabled ? "none" : "copy";
    zone.classList.toggle("dragging", !open.disabled);
  });
  zone.addEventListener("dragleave", (event) => {
    if (!zone.contains(event.relatedTarget)) zone.classList.remove("dragging");
  });
  zone.addEventListener("drop", (event) => {
    zone.classList.remove("dragging");
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    load(event.dataTransfer.files);
  });
  return { render, clear };
}
