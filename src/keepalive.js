// Tells the RESTORE-Skills page that embeds us that this session is in use, so that it does not sign the user out.
// Same message as publish() of @restore/messagebus, which is only on our private npm registry.
export default function keepalive() {
  const message = { channel: 'keepalive', payload: window.cboardSessionId };
  window.postMessage(message, '*');
  if (window.parent !== window) window.parent.postMessage(message, '*');
}
