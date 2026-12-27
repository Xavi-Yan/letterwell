// A conservative limit for interoperability, not a protocol maximum.
const maxLinkLength = 1800;

export class MailtoError extends Error {}

export function hasHeaderControl(value) {
  return /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(value);
}

// Accept a single unquoted ASCII mailbox. Leave display names, lists and
// internationalized addresses to the mail client.
function validRecipient(address) {
  const [local, domain, extra] = address.split("@");
  if (!local || !domain || extra !== undefined || address.length > 254)
    return false;
  const labels = domain.split(".");
  return (
    local.length <= 64 &&
    local
      .split(".")
      .every((part) => /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+$/.test(part)) &&
    labels.length >= 2 &&
    labels.every((label) =>
      /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label),
    )
  );
}

export function buildMailto({ to = "", subject = "", body }) {
  const address = to.trim();
  if (hasHeaderControl(to) || (address && !validRecipient(address)))
    throw new MailtoError("invalidRecipient");
  if (hasHeaderControl(subject)) throw new MailtoError("invalidSubject");

  // Encode each value once. Form encoding would turn spaces into plus signs.
  const recipient = encodeURIComponent(address).replace("%40", "@");
  const title = subject ? `subject=${encodeURIComponent(subject)}&` : "";
  const text = encodeURIComponent(body.replace(/\r\n?|\n/g, "\r\n"));
  const link = `mailto:${recipient}?${title}body=${text}`;
  if (link.length > maxLinkLength) throw new MailtoError("mailTooLong");
  return link;
}
