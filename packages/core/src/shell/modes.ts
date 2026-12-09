// The mode stack: which screen the title is in. A pause pushes over play and
// pops back to it; starting, a finale or a debug shot reset the stack to one
// mode. onChange hears every new top (a title mirrors it into its state).

export class ModeStack<M extends string> {
  private readonly stack: M[];
  private readonly onChange: ((top: M, prev: M) => void) | null;

  constructor(initial: M, onChange: ((top: M, prev: M) => void) | null = null) {
    this.stack = [initial];
    this.onChange = onChange;
  }

  get top(): M {
    return this.stack.at(-1) as M;
  }
  get depth() {
    return this.stack.length;
  }
  is(mode: M) {
    return this.top === mode;
  }
  push(mode: M) {
    const prev = this.top;
    this.stack.push(mode);
    this.onChange?.(mode, prev);
  }
  /** back to the mode underneath; the bottom mode never pops */
  pop() {
    if (this.stack.length < 2) {
      return;
    }
    const prev = this.stack.pop() as M;
    this.onChange?.(this.top, prev);
  }
  /** one mode, alone */
  reset(mode: M) {
    const prev = this.top;
    this.stack.length = 0;
    this.stack.push(mode);
    this.onChange?.(mode, prev);
  }
}
