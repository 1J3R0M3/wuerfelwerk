/** Text in die Zwischenablage. Gibt false zurück, wenn der Browser es nicht erlaubt. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
