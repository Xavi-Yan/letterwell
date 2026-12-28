import { setupEmailImport } from "./eml.js";

// Only an explicit click reads the clipboard. The textarea remains the source
// of truth for generation, including when its disclosure is collapsed.
async function readClipboardText() {
  return navigator.clipboard.readText();
}

const normalize = (text) => text.replace(/\r\n?/g, "\n");

export function setupReplyContext(t, onPendingChange) {
  const $ = (id) => document.getElementById(id);
  const field = $("context");
  const details = field.closest("details");
  const summary = details.querySelector("summary");
  const paste = $("paste-context");
  const replace = $("replace-context");
  const cancel = $("cancel-context");
  const message = $("context-message");
  let configured = false;
  let revision = 0;
  let pending = null;
  let notice = "";

  const email = setupEmailImport(field, {
    begin: () => begin("file"),
    cancel: invalidate,
    failed(key) {
      invalidate();
      showProblem(key);
    },
    finish(text, requestedRevision) {
      if (offerContext(text, "file", requestedRevision)) {
        invalidate();
        field.focus();
      }
    },
  });

  function render() {
    const included = Boolean(field.value.trim());
    const locale = $("locale").value;
    const limit = field.maxLength.toLocaleString(locale);
    $("context-title").textContent = t(included ? "contextIncluded" : "reply");
    $("context-count").textContent =
      `${field.value.length.toLocaleString(locale)} / ${limit}`;
    details.classList.toggle("included", included);
    paste.hidden = included;
    replace.hidden = !included;
    paste.disabled = replace.disabled = Boolean(pending) || !configured;
    email.render(paste.disabled);
    $("remove-context").hidden = !included;
    $("context-pending").hidden = pending !== "clipboard";
    message.hidden = !notice;
    message.textContent =
      notice === "contextLong" ? t(notice)(limit) : notice ? t(notice) : "";
  }

  function setLimit(limit) {
    field.maxLength = limit;
    configured = true;
    render();
  }

  // A cancelled read can still settle after another paste has started.
  function invalidate() {
    revision++;
    email.clear();
    pending = null;
    notice = "";
    render();
    onPendingChange();
  }

  function showProblem(key) {
    notice = key;
    details.open = true;
    render();
    field.focus();
  }

  function offerContext(text, source, requestedRevision) {
    if (requestedRevision !== revision) return;
    const value = normalize(text);
    if (!value.trim()) return showProblem("contextEmpty");
    if (value.length > field.maxLength) return showProblem("contextLong");
    const question = source === "file" ? "emlReplace" : "confirmReplace";
    if (field.value.trim() && !confirm(t(question))) return;
    field.value = value;
    details.open = true;
    return true;
  }

  function begin(source) {
    revision++;
    pending = source;
    notice = "";
    render();
    onPendingChange();
    return revision;
  }

  async function importContext() {
    if (pending) return;
    const requestedRevision = begin("clipboard");
    cancel.focus();
    try {
      const text = await readClipboardText();
      offerContext(text, "clipboard", requestedRevision);
    } catch {
      if (requestedRevision === revision) showProblem("contextUnavailable");
    } finally {
      if (requestedRevision === revision) {
        const restoreFocus = document.activeElement === cancel;
        pending = null;
        render();
        onPendingChange();
        if (restoreFocus) summary.focus();
      }
    }
  }

  function removeContext() {
    field.value = "";
    details.open = false;
    invalidate();
    summary.focus();
  }

  field.addEventListener("input", invalidate);
  field.addEventListener("paste", (event) => {
    // Native maxlength can otherwise silently paste just a prefix.
    const text = event.clipboardData?.getData("text/plain");
    if (!text) return;
    const selected = field.selectionEnd - field.selectionStart;
    if (
      field.value.length - selected + normalize(text).length >
      field.maxLength
    ) {
      event.preventDefault();
      invalidate();
      showProblem("contextLong");
    }
  });
  paste.addEventListener("click", importContext);
  replace.addEventListener("click", importContext);
  $("remove-context").addEventListener("click", removeContext);
  cancel.addEventListener("click", () => {
    invalidate();
    summary.focus();
  });
  return {
    render,
    setLimit,
    get pending() {
      return Boolean(pending);
    },
  };
}
