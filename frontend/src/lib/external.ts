/**
 * Try to open an external URL in a new tab.
 * Returns false when the environment blocks popups (e.g. an embedded preview iframe),
 * so the caller can show a fallback dialog with the URL and a copy action.
 */
export function tryOpenExternal(url: string): boolean {
  try {
    const win = window.open("", "_blank");
    if (!win) return false;
    try {
      win.opener = null;
    } catch {
      /* ignore */
    }
    win.location.href = url;
    return true;
  } catch {
    return false;
  }
}
