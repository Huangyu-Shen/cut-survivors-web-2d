// Hands the player a text file. Works from a file:// page, with no network.

/** Saves `text` as `name`; false when the browser refuses. */
export function downloadText(name: string, text: string): boolean {
  try {
    // The byte-order mark makes Windows Notepad read the Chinese correctly.
    const url = URL.createObjectURL(new Blob(['﻿', text], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}
