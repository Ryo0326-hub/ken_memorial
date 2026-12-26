const DISPLAY_COUNT = 4;
// Remember only public suggestions across visits to the chat in this tab.
let previous = new Set<string>();

/** Draw without replacement, reusing a previous question only for small pools. */
export function nextStarterPrompts(pool: readonly string[]): string[] {
  const unique = [...new Set(pool.map(prompt => prompt.trim()).filter(Boolean))];
  const fresh = unique.filter(prompt => !previous.has(prompt));
  const repeats = unique.filter(prompt => previous.has(prompt));
  const selected: string[] = [];
  while (selected.length < DISPLAY_COUNT && (fresh.length || repeats.length)) {
    const choices = fresh.length ? fresh : repeats;
    const index = Math.floor(Math.random() * choices.length);
    selected.push(choices.splice(index, 1)[0]);
  }
  previous = new Set(selected);
  return selected;
}
