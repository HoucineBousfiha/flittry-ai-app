/**
 * Returns a function that picks random positions in a list: every position comes up once before
 * any repeats, never the same one twice in a row. It hands out positions, not items, so a screen
 * always reads the text in the current language.
 */
export function createShuffleBag() {
  let bag: number[] = [];
  let last = -1;

  return (count: number): number => {
    if (bag.length === 0 || bag.some((i) => i >= count)) {
      bag = Array.from({ length: count }, (_, i) => i);
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      if (bag[bag.length - 1] === last) [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
    }
    last = bag.pop() as number;
    return last;
  };
}
