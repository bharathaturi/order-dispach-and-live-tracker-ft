/**
 * Computes HMAC-SHA256 webhook signature header matching backend PaymentSignatureVerifier:
 *   X-Signature: t=<unix_seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>
 */
export async function signWebhookPayload(secret, rawBodyString, unixSeconds = Math.floor(Date.now() / 1000)) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const message = `${unixSeconds}.${rawBodyString}`;
  const sigBuffer = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  const hex = Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `t=${unixSeconds},v1=${hex}`;
}
