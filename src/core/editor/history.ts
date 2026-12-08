/* Rückgängig und Wiederholen: Schnappschüsse als JSON-Text, gleiche Stände werden nicht doppelt gemerkt */

export class History {
  #past: string[] = [];
  #future: string[] = [];
  #now: string;

  constructor(start: string, readonly limit = 200) {
    this.#now = start;
  }

  get canUndo() { return this.#past.length > 0; }
  get canRedo() { return this.#future.length > 0; }
  get current() { return this.#now; }

  /** neuen Stand merken; true, wenn er sich vom bisherigen unterscheidet */
  push(state: string): boolean {
    if (state === this.#now) return false;
    this.#past.push(this.#now);
    if (this.#past.length > this.limit) this.#past.shift();
    this.#now = state;
    this.#future = [];
    return true;
  }

  undo(): string | null {
    const s = this.#past.pop();
    if (s === undefined) return null;
    this.#future.push(this.#now);
    return this.#now = s;
  }

  redo(): string | null {
    const s = this.#future.pop();
    if (s === undefined) return null;
    this.#past.push(this.#now);
    return this.#now = s;
  }

  /** neu anfangen, z. B. beim Öffnen einer anderen Vorlage */
  reset(state: string) {
    this.#past = [];
    this.#future = [];
    this.#now = state;
  }
}
