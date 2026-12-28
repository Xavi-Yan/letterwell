import PostalMime from "./vendor/postal-mime/postal-mime.js";

const maxHeadersSize = 128 * 1024;

// Require a real header block. PostalMime also accepts arbitrary text and
// recovers malformed header lines as body content.
function hasMessageHeaders(bytes) {
  const prefix = new TextDecoder().decode(bytes.slice(0, maxHeadersSize + 4));
  const end = prefix.search(/\r?\n\r?\n/);
  if (end < 1) return false;
  const lines = prefix.slice(0, end).split(/\r?\n/);
  return lines.every(
    (line, index) =>
      /^[!-9;-~]+:/.test(line) || (index > 0 && /^[ \t]/.test(line)),
  );
}

// PostalMime's combined text can include converted HTML from a sibling part.
// Inspect the pinned parser's MIME tree instead. Only a plain body is eligible.
function plainBody(node) {
  const type = node.contentType;
  const disposition = node.contentDisposition.parsed;
  if (
    (disposition.value && disposition.value !== "inline") ||
    "filename" in disposition.params ||
    "filename" in type.parsed.params ||
    "name" in type.parsed.params
  )
    return null;
  if (type.multipart) {
    // A related message's other parts are resources, not the message body.
    const parts =
      type.multipart === "related"
        ? node.childNodes.slice(0, 1)
        : node.childNodes;
    for (const child of parts) {
      const body = plainBody(child);
      if (body) return body;
    }
    return null;
  }
  // The parser recovers a missing multipart boundary as raw text. Do not
  // expose that raw content (which could contain headers or attachments).
  if (
    type.parsed.value !== "text/plain" ||
    !/^text\/plain\b/i.test(type.value.trim())
  )
    return null;
  if (
    !["7bit", "8bit", "binary", "base64", "quoted-printable"].includes(
      node.contentTransferEncoding.encoding,
    )
  )
    return null;
  const text = node.getTextContent().replace(/\r\n?/g, "\n").replace(/\n$/, "");
  return text.trim() && !text.includes("\0") ? text : null;
}

self.onmessage = async ({ data: file }) => {
  try {
    const parser = new PostalMime({
      maxHeadersSize,
      maxPartCount: 100,
      maxNestingDepth: 12,
      forceRfc822Attachments: true,
    });
    const bytes = await file.arrayBuffer();
    if (!hasMessageHeaders(bytes)) throw new Error();
    const message = await parser.parse(bytes);
    if (
      !message.headers.some((h) =>
        ["from", "subject", "date", "message-id", "content-type"].includes(
          h.key,
        ),
      )
    )
      throw new Error();
    const text = plainBody(parser.root);
    if (!text) {
      self.postMessage({ error: message.html ? "emlHtml" : "emlInvalid" });
      return;
    }
    const { name, address } = message.from ?? {};
    const from =
      name && address ? `${name} <${address}>` : address || name || "";
    self.postMessage({ from, subject: message.subject ?? "", text });
  } catch {
    self.postMessage({ error: "emlInvalid" });
  }
};
