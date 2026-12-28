import { buildMailto, hasHeaderControl, MailtoError } from "./mailto.js";
import { setupRefine } from "./refine.js";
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
    emlImport: "Import .eml",
    emlDrop: "or drop a saved email here · 2 MiB max",
    emlReading: "Reading email on this device…",
    emlCancel: "Cancel import",
    emlPreview: "Review saved email",
    emlFrom: "From",
    emlBody: "Original message",
    emlPrivacy:
      "Only the text below will be added. The file, headers and attachments stay on this device.",
    emlUse: "Use as original email",
    emlReplace: "Replace the original email with the reviewed text?",
    emlLong: "Shorten the text to fit the limit before adding it.",
    emlFile: "Choose one .eml file or paste the email manually.",
    emlSize: "Choose an email up to 2 MiB or paste the text manually.",
    emlTimeout: "Reading this file took too long. Paste the email manually.",
    emlHtml:
      "This email only has HTML. Copy the visible text from your mail app and paste it here.",
    emlInvalid:
      "No supported plain-text message found. Paste the email manually.",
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
    refineTitle: "Refine this draft",
    refinePrivacy:
      "Refining sends this draft and your edits to Anthropic, along with any custom instruction you apply.",
    shorter: "Shorter",
    warmer: "Warmer",
    grammar: "Fix grammar",
    moreOptions: "More options",
    moreFormal: "More formal",
    natural: "More natural",
    customEdit: "Custom instruction",
    customExample: "e.g. Start with the main question.",
    applyEdit: "Apply instruction",
    refining: "Refining your draft…",
    refineLimit: (max) =>
      `Shorten this draft to ${max.toLocaleString("en-US")} characters or fewer to refine it.`,
    compared: "Compared with the previous draft",
    viewSource: (n) => `View draft ${n}`,
    earlierWarnings: (n) => `Review earlier warnings from draft ${n}`,
    earlierHelp:
      "These warnings refer to that version before manual edits. Refining only checks changes to the submitted draft.",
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
      "The writing service declined this request. Please review the text and try again.",
    output_truncated:
      "The draft was cut short. Shorten the text and try again.",
    not_configured: "The host must configure ANTHROPIC_API_KEY on the server.",
    server_busy: "All writing slots are busy. Please try again shortly.",
    invalid_input:
      "Check the text, editing options, language and input lengths.",
    body_too_large: "The request is too large. Please shorten the text.",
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
    emlImport: "Importar .eml",
    emlDrop: "o suelta aquí un correo guardado · máx. 2 MiB",
    emlReading: "Leyendo el correo en este dispositivo…",
    emlCancel: "Cancelar importación",
    emlPreview: "Revisa el correo guardado",
    emlFrom: "De",
    emlBody: "Mensaje original",
    emlPrivacy:
      "Solo se añadirá el texto de abajo. El archivo, los encabezados y los adjuntos se quedan en este dispositivo.",
    emlUse: "Usar como correo original",
    emlReplace: "¿Reemplazar el correo original con el texto revisado?",
    emlLong: "Acorta el texto para que no supere el límite antes de añadirlo.",
    emlFile: "Elige un solo archivo .eml o pega el correo manualmente.",
    emlSize: "Elige un correo de hasta 2 MiB o pega el texto manualmente.",
    emlTimeout: "La lectura ha tardado demasiado. Pega el correo manualmente.",
    emlHtml:
      "Este correo solo contiene HTML. Copia el texto visible de tu aplicación de correo y pégalo aquí.",
    emlInvalid:
      "No se encontró un mensaje de texto sin formato compatible. Pega el correo manualmente.",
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
    refineTitle: "Mejora este borrador",
    refinePrivacy:
      "Al mejorar el borrador, se envían a Anthropic el texto, tus ediciones y cualquier instrucción que apliques.",
    shorter: "Más breve",
    warmer: "Más cercano",
    grammar: "Corregir gramática",
    moreOptions: "Más opciones",
    moreFormal: "Más formal",
    natural: "Más natural",
    customEdit: "Instrucción personalizada",
    customExample: "Por ejemplo, empieza con la pregunta principal.",
    applyEdit: "Aplicar instrucción",
    refining: "Mejorando el borrador…",
    refineLimit: (max) =>
      `Acorta el borrador a un máximo de ${max.toLocaleString("es-ES")} caracteres para mejorarlo.`,
    compared: "Comparado con el borrador anterior",
    viewSource: (n) => `Ver borrador ${n}`,
    earlierWarnings: (n) => `Revisa los avisos del borrador ${n}`,
    earlierHelp:
      "Estos avisos corresponden a esa versión antes de editarla. Al mejorar el texto solo se comprueban los cambios respecto al borrador enviado.",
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
      "El servicio no pudo aceptar la solicitud. Revisa el texto.",
    output_truncated:
      "El borrador quedó incompleto. Acorta el texto y vuelve a intentarlo.",
    not_configured:
      "El administrador debe configurar ANTHROPIC_API_KEY en el servidor.",
    server_busy: "El servicio está ocupado. Inténtalo en unos instantes.",
    invalid_input:
      "Revisa el texto, las opciones, el idioma y los límites de longitud.",
    body_too_large: "La solicitud es demasiado grande. Acorta el texto.",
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
let pendingAction = null;
let config = null;
let copyTimer;
let mailProblem = "";
const mailOptions = $("mail-options");
const recipient = $("mail-to");
const subject = $("mail-subject");
// Only explicit refinement submits the selected draft to the server.
const drafts = [];
let current = -1;
let editorRevision = 0;

const t = (key) => messages[locale][key] || messages["en-US"][key];

const replyContext = setupReplyContext(t, updateGenerateButton);
const refine = setupRefine(t, (payload) => submitDraft(payload, current));

function updateGenerateButton() {
  $("generate").disabled =
    Boolean(pendingAction) || !config || replyContext.pending;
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
  $("generate-label").textContent = t(
    pendingAction === "writing" ? "writing" : "write",
  );
  thoughts.setCustomValidity("");
  $("previous-draft").setAttribute("aria-label", t("previousDraft"));
  $("next-draft").setAttribute("aria-label", t("nextDraft"));
  replyContext.render();
  renderSource();
  error("", $("refine-error"));
  renderHandoff();
  renderHistory();
  renderReview();
}
function error(message, target = $("error")) {
  target.textContent = message;
  target.hidden = !message;
}
function setPendingAction(value) {
  pendingAction = value;
  const busy = Boolean(value);
  $("clear-drafts").disabled = busy;
  refine.render(drafts[current], config, busy);
  updateGenerateButton();
  $("generate-label").textContent = t(
    value === "writing" ? "writing" : "write",
  );
  document.querySelector(".result").setAttribute("aria-busy", String(busy));
  $("status").textContent = value ? t(value) : "";
}
function renderWarnings(items, warnings) {
  items.replaceChildren();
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

function renderReview() {
  const draft = drafts[current];
  const warnings = draft && draft.text === draft.original ? draft.warnings : [];
  $("review").hidden = !warnings.length;
  renderWarnings($("review-items"), warnings);
  refine.render(draft, config, Boolean(pendingAction));
  renderStatus();
}

function renderStatus() {
  const draft = drafts[current];
  if (pendingAction) $("status").textContent = t(pendingAction);
  else if (!draft) $("status").textContent = "";
  else if (draft.text !== draft.original) $("status").textContent = t("edited");
  else
    $("status").textContent = t(
      draft.warnings.length ? "reviewReady" : "complete",
    );
}

function renderSource() {
  const draft = drafts[current];
  const source = draft?.sourceIndex;
  $("draft-source").hidden = source == null;
  $("view-source").textContent =
    source == null ? "" : t("viewSource")(source + 1);
  const earlier = $("earlier-warnings");
  const index = draft?.warningIndex;
  earlier.hidden = index == null;
  earlier.querySelector("summary").textContent =
    index == null ? "" : t("earlierWarnings")(index + 1);
  renderWarnings(
    earlier.querySelector(".warning-items"),
    drafts[index]?.warnings ?? [],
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
  $("earlier-warnings").open = false;
  error("", $("refine-error"));
  renderSource();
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

$("view-source").addEventListener("click", () => {
  selectDraft(drafts[current].sourceIndex);
  output.focus();
});
$("previous-draft").addEventListener("click", () => selectDraft(current - 1));
$("next-draft").addEventListener("click", () => selectDraft(current + 1));
$("view-latest").addEventListener("click", () =>
  selectDraft(drafts.length - 1),
);
$("clear-drafts").addEventListener("click", () => {
  if (pendingAction || !confirm(t("confirmClear"))) return;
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
form.addEventListener("submit", (event) => {
  event.preventDefault();
  if ($("generate").disabled) return;
  if (!thoughts.value.trim()) {
    thoughts.setCustomValidity(t("required"));
    thoughts.reportValidity();
    return;
  }
  submitDraft(
    {
      thoughts: thoughts.value.trim(),
      tone: form.elements.tone.value,
      context: $("context").value.trim(),
      locale,
    },
    null,
  );
});

async function submitDraft(payload, sourceIndex) {
  if (pendingAction || !config || !$("access-token").reportValidity()) return;
  const refining = sourceIndex !== null;
  const target = $(refining ? "refine-error" : "error");
  error("");
  error("", $("refine-error"));
  resetCopyLabel();
  const submittedRevision = editorRevision;
  // Snapshot local fields before awaiting. Later edits stay with the source.
  const source = refining ? drafts[sourceIndex] : null;
  const metadata = {
    sourceIndex,
    locale: payload.locale,
    isReply: source?.isReply ?? Boolean(payload.context),
    to: source?.to ?? "",
    subject: source?.subject ?? "",
    // A repeated error produces no new difference. Keep the nearest earlier check.
    warningIndex: source?.warnings.length ? sourceIndex : source?.warningIndex,
  };
  setPendingAction(refining ? "refining" : "writing");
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
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      error(t(data?.code) || data?.error || t("unexpected"), target);
      return;
    }
    if (typeof data?.text !== "string" || !data.text.trim()) {
      error(t("unexpected"), target);
      return;
    }
    // Match textarea newline normalization before comparing for manual edits.
    const text = data.text.replace(/\r\n?/g, "\n");
    drafts.push({
      text,
      original: text,
      warnings: data.warnings ?? [],
      ...metadata,
    });
    if (editorRevision === submittedRevision) {
      selectDraft(drafts.length - 1);
    } else {
      // Reassigning output.value here would also move the writer's cursor.
      $("new-draft").hidden = false;
      renderHistory();
    }
  } catch (err) {
    error(
      t(err.name === "AbortError" ? "provider_timeout" : "networkError"),
      target,
    );
  } finally {
    clearTimeout(timer);
    setPendingAction(null);
    if (target.hidden) renderStatus();
  }
}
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
