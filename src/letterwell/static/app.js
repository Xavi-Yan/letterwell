import { buildMailto, hasHeaderControl, MailtoError } from "./mailto.js";
import { setupReplyContext } from "./reply-context.js";

const messages = {
  "en-US": {
    language: "Language",
    eyebrow: "A LITTLE CLARITY GOES A LONG WAY",
    headline: "Your thoughts.\nA little more considered.",
    lede: "From a few rough notes to an email that sounds like you, at your best.",
    start: "Start with what’s on your mind",
    notes: "Your notes",
    notesHelp:
      "An idea, a few bullet points, or a messy first draft. We’ll find the words.",
    notesPlaceholder:
      "e.g. Thank Sam for the meeting. Loved the proposal, but need until Friday to review the budget.",
    noPerfect: "No perfect sentences required.",
    tone: "Set the tone",
    professional: "Professional",
    warm: "Warm",
    concise: "Concise",
    formal: "Formal",
    casual: "Casual",
    persuasive: "Persuasive",
    reply: "Replying to something?",
    pasteEmail: "Paste email",
    contextIncluded: "Original email included",
    removeContext: "Remove",
    reviewContext: "Review",
    hideContext: "Hide",
    replaceContext: "Replace from clipboard",
    confirmReplace:
      "Replace the original email with the text on your clipboard?",
    readingContext: "Reading clipboard…",
    cancelContext: "Cancel paste",
    contextUnavailable:
      "Can’t read the clipboard. Paste the email manually or type it in.",
    contextEmpty:
      "No text found on the clipboard. Copy the email text or paste it manually.",
    contextLong: (limit) =>
      `The email is too long. Paste up to ${limit} characters. Nothing was changed.`,
    original: "Original email",
    contextHelp: "Paste or type the message you’re replying to.",
    contextPlaceholder: "Paste the original email here…",
    password: "Access password",
    passwordHelp:
      "Use the password from this site’s host. It is kept only in this tab.",
    write: "Write my email",
    writing: "Finding the right words…",
    shortcut: "Or press ⌘ / Ctrl + Enter",
    reviewTitle: "Check these details",
    reviewHelp:
      "These differences may be intentional. Only common formats are checked.",
    missing: "Missing from draft",
    added: "New in draft",
    amount: "Amount",
    date: "Date",
    time: "Time",
    percent: "Percentage",
    url: "Link",
    phone: "Phone",
    email: "Email address",
    edited:
      "The check covered the generated draft. Your edits haven’t been checked.",
    reviewReady:
      "Your draft is ready. Review the flagged details before sending.",
    result: "Make it your own",
    draft: "YOUR DRAFT",
    draftPosition: (position, total) => `Draft ${position} of ${total}`,
    previousDraft: "Previous draft",
    nextDraft: "Next draft",
    clearDrafts: "Clear drafts",
    confirmClear:
      "Clear all drafts and edits from this page? Your notes will stay.",
    keptDraft: "New draft ready. Your edits are safe.",
    viewLatest: "View new draft",
    emptyTitle: "Good words start here.",
    emptyHelp:
      "Add your notes and choose a tone.\nWe’ll take care of the first draft.",
    yourEmail: "Your email",
    editHint: "Drafts and edits stay here until you clear them or reload.",
    copy: "Copy email",
    copyReply: "Copy reply",
    replyHint:
      "Paste your reply into the original conversation to keep the thread.",
    mailOptions: "Add recipient or subject",
    mailTo: "To",
    mailSubject: "Subject",
    openMail: "Open in Mail",
    mailHint:
      "Your mail app receives this draft, recipient and subject for review. If it doesn’t open, copy the email.",
    invalidRecipient:
      "Enter one email address, such as sam@example.com, or leave To blank.",
    invalidSubject: "Enter a single line of text for the subject.",
    mailTooLong:
      "This message is too long for a mail link. Copy the full email instead.",
    mailUnavailable: "Couldn’t open a mail link. Copy the email instead.",
    copied: "Copied!",
    complete: "Your draft is ready. Review and edit before sending.",
    privacy:
      "When you generate a draft, your notes and any included original email go to Anthropic. Letterwell does not save them.",
    footer: "Thoughtfully written. Simply sent by you.",
    required: "Add a few notes first.",
    configError:
      "Could not load the editor configuration. Please reload this page.",
    networkError:
      "Cannot reach the server. Check your connection and try again.",
    copyError:
      "Could not copy automatically. Select the email text and copy it manually.",
    unexpected: "The server returned an unexpected response. Please try again.",
    unauthorized: "Enter the correct access password from this site’s host.",
    rate_limit: "Too many requests. Please wait a minute before trying again.",
    provider_rate_limit:
      "The writing service is busy or its usage limit was reached. Try again later.",
    provider_timeout: "The writing service timed out. Please try again.",
    provider_unavailable:
      "The writing service is temporarily unavailable. Please try again later.",
    provider_auth:
      "The server’s API key was rejected. Ask the host to check configuration.",
    provider_model:
      "The configured model is unavailable. Ask the host to check ANTHROPIC_MODEL.",
    provider_request:
      "The writing service could not complete the request. Please try again later.",
    provider_response:
      "The writing service returned an invalid response. Please try again.",
    provider_refusal:
      "The writing service declined this request. Please revise your notes.",
    output_truncated:
      "The draft was cut short. Shorten your notes or original email and try again.",
    not_configured: "The host must configure ANTHROPIC_API_KEY on the server.",
    server_busy: "All writing slots are busy. Please try again shortly.",
    invalid_input: "Check your notes, tone, language, and input lengths.",
    body_too_large:
      "The request is too large. Please shorten your notes or original email.",
  },
  "es-ES": {
    language: "Idioma",
    eyebrow: "UN POCO DE CLARIDAD LO CAMBIA TODO",
    headline: "Tus ideas.\nUn poco más cuidadas.",
    lede: "De unas notas sueltas a un correo que suene a ti, en tu mejor versión.",
    start: "Empieza con lo que tienes en mente",
    notes: "Tus notas",
    notesHelp:
      "Una idea, unas viñetas o un primer borrador. Encontraremos las palabras.",
    notesPlaceholder:
      "Por ejemplo: Agradecer a Sam la reunión. Me gustó la propuesta, pero necesito hasta el viernes para revisar el presupuesto.",
    noPerfect: "No hacen falta frases perfectas.",
    tone: "Elige el tono",
    professional: "Profesional",
    warm: "Cálido",
    concise: "Conciso",
    formal: "Formal",
    casual: "Informal",
    persuasive: "Persuasivo",
    reply: "¿Estás respondiendo a un correo?",
    pasteEmail: "Pegar correo",
    contextIncluded: "Correo original incluido",
    removeContext: "Quitar",
    reviewContext: "Revisar",
    hideContext: "Ocultar",
    replaceContext: "Reemplazar desde el portapapeles",
    confirmReplace:
      "¿Reemplazar el correo original con el texto del portapapeles?",
    readingContext: "Leyendo el portapapeles…",
    cancelContext: "Cancelar pegado",
    contextUnavailable:
      "No se pudo leer el portapapeles. Pega el correo manualmente o escríbelo.",
    contextEmpty:
      "No hay texto en el portapapeles. Copia el texto del correo o pega el mensaje manualmente.",
    contextLong: (limit) =>
      `El correo es demasiado largo. Pega hasta ${limit} caracteres. No se ha cambiado nada.`,
    original: "Correo original",
    contextHelp: "Pega o escribe el mensaje al que respondes.",
    contextPlaceholder: "Pega el correo original aquí…",
    password: "Contraseña de acceso",
    passwordHelp:
      "Usa la contraseña del administrador. Solo se conserva en esta pestaña.",
    write: "Escribir mi correo",
    writing: "Buscando las palabras…",
    shortcut: "O pulsa ⌘ / Ctrl + Intro",
    reviewTitle: "Revisa estos datos",
    reviewHelp:
      "Las diferencias pueden ser intencionadas. Solo se comprueban formatos habituales.",
    missing: "Falta en el borrador",
    added: "Nuevo en el borrador",
    amount: "Importe",
    date: "Fecha",
    time: "Hora",
    percent: "Porcentaje",
    url: "Enlace",
    phone: "Teléfono",
    email: "Dirección de correo",
    edited:
      "Solo se comprobó el borrador generado. Tus ediciones no se han comprobado.",
    reviewReady:
      "Tu borrador está listo. Revisa los datos señalados antes de enviarlo.",
    result: "Dale tu toque personal",
    draft: "TU BORRADOR",
    draftPosition: (position, total) => `Borrador ${position} de ${total}`,
    previousDraft: "Borrador anterior",
    nextDraft: "Borrador siguiente",
    clearDrafts: "Borrar borradores",
    confirmClear:
      "¿Borrar todos los borradores y cambios de esta página? Se conservarán tus notas.",
    keptDraft: "Nuevo borrador listo. Conservamos tus cambios.",
    viewLatest: "Ver nuevo borrador",
    emptyTitle: "Las buenas palabras empiezan aquí.",
    emptyHelp:
      "Añade tus notas y elige un tono.\nNos ocupamos del primer borrador.",
    yourEmail: "Tu correo",
    editHint:
      "Los borradores y cambios se conservan hasta que los borres o recargues la página.",
    copy: "Copiar correo",
    copyReply: "Copiar respuesta",
    replyHint:
      "Pega tu respuesta en la conversación original para mantener el hilo.",
    mailOptions: "Añadir destinatario o asunto",
    mailTo: "Para",
    mailSubject: "Asunto",
    openMail: "Abrir en Mail",
    mailHint:
      "Tu aplicación de correo recibe el borrador, el destinatario y el asunto para que los revises. Si no se abre, copia el correo.",
    invalidRecipient:
      "Escribe una sola dirección de correo, como sam@example.com, o deja el campo Para vacío.",
    invalidSubject: "Escribe el asunto en una sola línea.",
    mailTooLong:
      "El mensaje es demasiado largo para abrirlo con un enlace. Copia el correo completo.",
    mailUnavailable: "No se pudo abrir el enlace. Copia el correo.",
    copied: "¡Copiado!",
    complete: "Tu borrador está listo. Revísalo antes de enviarlo.",
    privacy:
      "Al generar un borrador, tus notas y el correo original incluido se envían a Anthropic. Letterwell no los guarda.",
    footer: "Escrito con cuidado. Enviado por ti.",
    required: "Añade algunas notas primero.",
    configError: "No se pudo cargar la configuración. Recarga esta página.",
    networkError:
      "No se puede conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo.",
    copyError:
      "No se pudo copiar. Selecciona el texto del correo y cópialo manualmente.",
    unexpected:
      "El servidor devolvió una respuesta inesperada. Inténtalo de nuevo.",
    unauthorized:
      "Introduce la contraseña de acceso que te haya dado el administrador.",
    rate_limit:
      "Demasiadas solicitudes. Espera un minuto antes de intentarlo de nuevo.",
    provider_rate_limit:
      "El servicio está ocupado o ha alcanzado su límite de uso. Inténtalo más tarde.",
    provider_timeout: "El servicio ha tardado demasiado. Inténtalo de nuevo.",
    provider_unavailable:
      "El servicio no está disponible temporalmente. Inténtalo más tarde.",
    provider_auth:
      "La clave API del servidor fue rechazada. Contacta con el administrador.",
    provider_model:
      "El modelo configurado no está disponible. El administrador debe revisar ANTHROPIC_MODEL.",
    provider_request:
      "El servicio no pudo completar la solicitud. Inténtalo más tarde.",
    provider_response:
      "El servicio devolvió una respuesta no válida. Inténtalo de nuevo.",
    provider_refusal:
      "El servicio no pudo aceptar la solicitud. Revisa tus notas.",
    output_truncated:
      "El borrador quedó incompleto. Acorta las notas o el correo original y vuelve a intentarlo.",
    not_configured:
      "El administrador debe configurar ANTHROPIC_API_KEY en el servidor.",
    server_busy: "El servicio está ocupado. Inténtalo en unos instantes.",
    invalid_input:
      "Revisa tus notas, el tono, el idioma y la longitud del texto.",
    body_too_large:
      "La solicitud es demasiado grande. Acorta las notas o el correo original.",
  },
};

const $ = (id) => document.getElementById(id);
const form = $("email-form");
const thoughts = $("thoughts");
const output = $("output");
let locale = (navigator.languages?.[0] || navigator.language || "").startsWith(
  "es",
)
  ? "es-ES"
  : "en-US";
try {
  const saved = localStorage.getItem("letterwell-locale");
  if (messages[saved]) locale = saved;
} catch {
  /* Storage may be disabled; the editor still works. */
}
let busy = false;
let config = null;
let copyTimer;
let mailProblem = "";
const mailOptions = $("mail-options");
const recipient = $("mail-to");
const subject = $("mail-subject");
// Drafts live only on this page. Edits never become generation inputs.
const drafts = [];
let current = -1;
let editorRevision = 0;

const t = (key) => messages[locale][key] || messages["en-US"][key];

const replyContext = setupReplyContext(t, updateGenerateButton);

function updateGenerateButton() {
  $("generate").disabled = busy || !config || replyContext.pending;
}

function translate() {
  document.documentElement.lang = locale === "es-ES" ? "es" : "en";
  $("locale").value = locale;
  $("locale").setAttribute("aria-label", t("language"));
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    element.textContent = t(element.dataset.i18n);
  });
  document.querySelectorAll("[data-placeholder]").forEach((element) => {
    element.placeholder = t(element.dataset.placeholder);
  });
  $("generate-label").textContent = t(busy ? "writing" : "write");
  thoughts.setCustomValidity("");
  $("previous-draft").setAttribute("aria-label", t("previousDraft"));
  $("next-draft").setAttribute("aria-label", t("nextDraft"));
  replyContext.render();
  renderHandoff();
  renderHistory();
  renderReview();
}
function error(message) {
  $("error").textContent = message;
  $("error").hidden = !message;
}
function setBusy(value) {
  busy = value;
  $("clear-drafts").disabled = busy;
  updateGenerateButton();
  $("generate-label").textContent = t(value ? "writing" : "write");
  document.querySelector(".result").setAttribute("aria-busy", String(value));
  $("status").textContent = value ? t("writing") : "";
}
function renderReview() {
  const draft = drafts[current];
  const warnings = draft?.warnings ?? [];
  const edited = draft && draft.text !== draft.original;
  const panel = $("review");
  const items = $("review-items");
  items.replaceChildren();
  panel.hidden = edited || !warnings.length;
  if (!panel.hidden) {
    for (const warning of warnings) {
      const group = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = t(warning.kind);
      group.append(title);
      for (const field of ["missing", "added"]) {
        if (!warning[field].length) continue;
        const row = document.createElement("div");
        const label = document.createElement("span");
        label.textContent = t(field);
        const values = document.createElement("bdi");
        values.textContent = warning[field].join(" · ");
        row.append(label, values);
        group.append(row);
      }
      items.append(group);
    }
  }
  renderStatus();
}

function renderStatus() {
  const draft = drafts[current];
  if (busy) $("status").textContent = t("writing");
  else if (!draft) $("status").textContent = "";
  else if (draft.text !== draft.original) $("status").textContent = t("edited");
  else
    $("status").textContent = t(
      draft.warnings.length ? "reviewReady" : "complete",
    );
}

function renderHistory() {
  $("draft-history").hidden = !drafts.length;
  $("draft-position").textContent = drafts.length
    ? t("draftPosition")(current + 1, drafts.length)
    : "";
  $("previous-draft").disabled = current <= 0;
  $("next-draft").disabled = current >= drafts.length - 1;
  if (current === drafts.length - 1) $("new-draft").hidden = true;
}

function resetCopyLabel() {
  clearTimeout(copyTimer);
  $("copy").textContent = t(drafts[current]?.isReply ? "copyReply" : "copy");
}

function renderHandoff() {
  const draft = drafts[current];
  const compose = draft && !draft.isReply;
  mailOptions.hidden = $("open-mail").hidden = !compose;
  $("open-mail").disabled = $("copy").disabled = !output.value.trim();
  $("handoff-hint").textContent = t(
    !draft ? "editHint" : compose ? "mailHint" : "replyHint",
  );
  $("mail-error").hidden = !mailProblem;
  $("mail-error").textContent = mailProblem ? t(mailProblem) : "";
  $("mail-preview").textContent =
    recipient.value.trim() || subject.value.trim();
  resetCopyLabel();
}

function selectDraft(index) {
  current = index;
  editorRevision++;
  const draft = drafts[current];
  output.value = draft?.text ?? "";
  // A draft emptied by hand must remain editable when reopened.
  output.hidden = !draft;
  $("empty-state").hidden = Boolean(draft);
  recipient.value = draft?.to ?? "";
  subject.value = draft?.subject ?? "";
  mailOptions.open = Boolean(recipient.value || subject.value);
  mailProblem = "";
  renderHandoff();
  renderHistory();
  renderReview();
}

$("previous-draft").addEventListener("click", () => selectDraft(current - 1));
$("next-draft").addEventListener("click", () => selectDraft(current + 1));
$("view-latest").addEventListener("click", () =>
  selectDraft(drafts.length - 1),
);
$("clear-drafts").addEventListener("click", () => {
  if (busy || !confirm(t("confirmClear"))) return;
  drafts.length = 0;
  selectDraft(-1);
  error("");
  thoughts.focus();
});

$("locale").addEventListener("change", (event) => {
  locale = event.target.value;
  try {
    localStorage.setItem("letterwell-locale", locale);
  } catch {
    /* Optional preference. */
  }
  translate();
  error("");
});
thoughts.addEventListener("input", () => {
  thoughts.setCustomValidity("");
  $("notes-count").textContent =
    `${thoughts.value.length.toLocaleString(locale)} / ${Number(5000).toLocaleString(locale)}`;
});
output.addEventListener("input", () => {
  drafts[current].text = output.value;
  editorRevision++;
  renderReview();
  mailProblem = "";
  renderHandoff();
});

for (const [field, key] of [
  [recipient, "to"],
  [subject, "subject"],
]) {
  field.addEventListener("input", () => {
    drafts[current][key] = field.value;
    editorRevision++;
    mailProblem = "";
    renderHandoff();
  });
  // A single-line input would otherwise silently join pasted header lines.
  field.addEventListener("paste", (event) => {
    if (!hasHeaderControl(event.clipboardData?.getData("text/plain") ?? ""))
      return;
    event.preventDefault();
    mailProblem = key === "to" ? "invalidRecipient" : "invalidSubject";
    renderHandoff();
  });
}

$("open-mail").addEventListener("click", () => {
  const draft = drafts[current];
  if (!draft || draft.isReply || !output.value.trim()) return;
  try {
    const link = document.createElement("a");
    link.href = buildMailto({
      to: recipient.value,
      subject: subject.value,
      body: output.value,
    });
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.click();
    mailProblem = "";
  } catch (err) {
    mailProblem = err instanceof MailtoError ? err.message : "mailUnavailable";
    if (
      mailProblem === "invalidRecipient" ||
      mailProblem === "invalidSubject"
    ) {
      mailOptions.open = true;
      (mailProblem === "invalidRecipient" ? recipient : subject).focus();
    }
  }
  renderHandoff();
});
form.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
    event.preventDefault();
    if (!$("generate").disabled) form.requestSubmit();
  }
});
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if ($("generate").disabled) return;
  if (!thoughts.value.trim()) {
    thoughts.setCustomValidity(t("required"));
    thoughts.reportValidity();
    return;
  }
  error("");
  resetCopyLabel();
  const submittedContext = $("context").value.trim();
  const submittedRevision = editorRevision;
  setBusy(true);
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    (config.request_timeout_seconds + 5) * 1000,
  );
  try {
    const response = await fetch("/api/generate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Access-Token": $("access-token").value,
      },
      body: JSON.stringify({
        thoughts: thoughts.value.trim(),
        tone: form.elements.tone.value,
        context: submittedContext,
        locale,
      }),
      signal: controller.signal,
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      error(t(data?.code) || data?.error || t("unexpected"));
      return;
    }
    if (typeof data?.text !== "string" || !data.text.trim()) {
      error(t("unexpected"));
      return;
    }
    // Match textarea newline normalization before comparing for manual edits.
    const text = data.text.replace(/\r\n?/g, "\n");
    drafts.push({
      text,
      original: text,
      warnings: data.warnings ?? [],
      isReply: Boolean(submittedContext),
      to: "",
      subject: "",
    });
    if (editorRevision === submittedRevision) {
      selectDraft(drafts.length - 1);
    } else {
      // Reassigning output.value here would also move the writer's cursor.
      $("new-draft").hidden = false;
      renderHistory();
    }
  } catch (err) {
    error(t(err.name === "AbortError" ? "provider_timeout" : "networkError"));
  } finally {
    clearTimeout(timer);
    setBusy(false);
    if (!$("error").hidden) $("status").textContent = "";
    else renderStatus();
  }
});
$("copy").addEventListener("click", async () => {
  const revision = editorRevision;
  try {
    await navigator.clipboard.writeText(output.value);
    if (revision !== editorRevision) return;
    $("copy").textContent = t("copied");
    clearTimeout(copyTimer);
    copyTimer = setTimeout(resetCopyLabel, 2000);
  } catch {
    if (revision !== editorRevision) return;
    error(t("copyError"));
    output.focus();
    output.select();
  }
});

translate();
try {
  const response = await fetch("/api/config", {
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Configuration unavailable");
  config = await response.json();
  $("password-field").hidden = !config.requires_access_token;
  $("access-token").required = config.requires_access_token;
  replyContext.setLimit(config.max_context_length);
  updateGenerateButton();
} catch {
  error(t("configError"));
}
