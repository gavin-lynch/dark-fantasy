// A state machine's state and the seconds spent in it: the brains tick st
// each frame, read it for their beats, and enter() a new state with its
// clock from 0.

/** a state and the seconds spent in it */
export interface Timed<S> {
  state: S;
  /** seconds in the state */
  st: number;
}

/** switch to `state`, its clock from 0 */
export function enter<S>(timed: Timed<S>, state: S): void {
  timed.state = state;
  timed.st = 0;
}
