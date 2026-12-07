// Event queues, dispatched as a table. Producers push plain records — one
// field names the event, the rest describe it ({hit: point, power: 1}) — and
// the game registers a handler per event name instead of one growing
// if-chain. `drain` walks a producer's queue, fires every handler whose
// field is set on that record (in registration order, like the chain did),
// and clears the queue. Modifier fields nobody registers ride along harmlessly.
export class EventRouter<E> {
  private readonly handlers = new Map<string, (e: E) => void>();

  /** register a handler for records where `name` is set; chainable */
  on(name: string, fn: (e: E) => void) {
    this.handlers.set(name, fn);
    return this;
  }

  drain(events: E[]) {
    for (const record of events) {
      const fields = record as Record<string, unknown>;
      for (const [name, fn] of this.handlers) {
        if (fields[name]) {
          fn(record);
        }
      }
    }
    events.length = 0;
  }
}
