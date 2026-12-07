// Action bindings as data: idTech's +attack/+forward tables in one object.
// Each key says everything it can do — push an axis, hold a named state,
// press a named action, command the menus per mode — and the game consumes
// only named actions. Key codes live nowhere else, so rebinding is editing
// the title's table (InputMap.keys, intents.ts); the engine ships none.
export interface KeyBind {
  /** push the named axis this direction while held */
  axis?: [axis: string, dir: number];
  /** the named hold is active while it's down */
  hold?: string;
  /** the named press fires once per keydown */
  press?: string;
  /** swallow the browser default (space would scroll the page) */
  stop?: boolean;
  /** menu command, by mode; "*" fires in any mode */
  menu?: Record<string, string>;
}

export type Bindings = Record<string, KeyBind>;

// tracks a bindings table against key events: the holds down, the axes they
// push, the presses that fired since the last frame
export class KeyActions {
  private readonly binds: Bindings;
  private readonly downSet = new Set<string>();
  private readonly hits = new Set<string>();

  constructor(binds: Bindings) {
    this.binds = binds;
  }

  /** note a key going down; the caller fires its press if nothing swallows it */
  down(code: string): KeyBind | undefined {
    this.downSet.add(code);
    return this.binds[code];
  }

  release(code: string) {
    this.downSet.delete(code);
  }

  /** every bound key lets go (window blur) */
  clear() {
    this.downSet.clear();
  }

  /** fire a press directly: a mouse click is a swing too */
  tap(name: string) {
    this.hits.add(name);
  }

  /** drop named presses (pausing swallows the jump/use/dash mid-flip) */
  drop(names: string[]) {
    for (const n of names) {
      this.hits.delete(n);
    }
  }

  /** all presses have been read; start the next frame fresh */
  clearHits() {
    this.hits.clear();
  }

  /** the menu command a key carries for this mode, if any */
  menuCmd(code: string, mode: string) {
    const menu = this.binds[code]?.menu;
    return menu ? (menu[mode] ?? menu["*"]) : undefined;
  }

  hit(name: string) {
    return this.hits.has(name);
  }

  axis(name: string) {
    let v = 0;
    for (const [code, b] of Object.entries(this.binds)) {
      if (this.downSet.has(code) && b.axis && b.axis[0] === name) {
        v += b.axis[1];
      }
    }
    return v;
  }

  held(name: string) {
    for (const [code, b] of Object.entries(this.binds)) {
      if (this.downSet.has(code) && b.hold === name) {
        return true;
      }
    }
    return false;
  }
}
