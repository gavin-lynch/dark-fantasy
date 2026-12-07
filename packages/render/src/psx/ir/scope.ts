// The TSL lowering's locals: a block's variables by name, falling back to
// the enclosing block's.
import type { TslNode } from "../compose/tsl/nodes.ts";
import type { TslScope } from "./ir.ts";

/** locals by name, block by block */
export class Scope {
  private readonly vars = new Map<string, TslNode>();
  private readonly parent: Scope | null;

  constructor(parent: Scope | null) {
    this.parent = parent;
  }
  get(name: string): TslNode | undefined {
    return this.vars.get(name) ?? this.parent?.get(name);
  }
  set(name: string, node: TslNode) {
    this.vars.set(name, node);
  }
  api(lookup: (name: string) => TslNode): TslScope {
    return {
      get: (name) => lookup(name),
      set: (name, node) => this.set(name, node as TslNode),
    };
  }
}
