let pending: Promise<void> | undefined;

// The browser cannot cancel an issued clipboard write. Queue later writes so an
// older completion cannot be the final write, and skip queued requests that lost ownership.
export function copyLink(text: string, ownsRequest: () => boolean): Promise<void> {
  const write = async () => {
    if (ownsRequest()) await navigator.clipboard.writeText(text);
  };
  const request = pending ? pending.then(write, write) : write();
  pending = request;
  const clear = () => { if (pending === request) pending = undefined; };
  void request.then(clear, clear);
  return request;
}
