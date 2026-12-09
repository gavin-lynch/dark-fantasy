// The transients' loop: walk a list from the end, updating each item, and
// drop the ones that are spent. Backwards, so an item removed never shifts
// one still to come; i is the item's index when it is updated.

/** walks list from its end; each item fn returns false for is removed */
export function sweep<T>(list: T[], fn: (item: T, i: number) => boolean): void {
  for (let i = list.length - 1; i >= 0; i -= 1) {
    if (!fn(list[i], i)) {
      list.splice(i, 1);
    }
  }
}
