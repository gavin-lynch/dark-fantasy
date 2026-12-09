// The TSL lowering: builds node graphs from the same IR the GLSL printer
// prints, in the same operation order (the acceptance bar is identical
// pixels, so the tree's shape is the graph's shape). The conventions it
// lowers by:
//  - binary operators become chain methods on the left operand; a number
//    on the left becomes float(n), a number on the right stays a number;
//  - builtin calls take the chain form on their first argument, except
//    mix, which stays free: the chain form rotates its arguments;
//  - a ternary is select(); a unary minus is mul(-1.0);
//  - a "bool" uniform is a 0/1 float: tested > 0.5, and !b is < 0.5;
//  - an array uniform indexed by a constant is one node per element, any
//    other index reads the uniform array's element();
//  - int(x) is floor().toInt() (exact for the non-negative values it reads);
//  - `if (c) discard;` is c.discard();
//  - hold(e, name), the hints' names / bind / rebind and alt statements
//    carry what the GLSL leaves unsaid (where the graph keeps variables).
import type { Features } from "../core/features.ts";
import { gateOn } from "../core/features.ts";
import type { TslNode } from "../compose/tsl/nodes.ts";
import {
  Fn,
  If,
  attribute,
  float,
  mat3,
  mix,
  select,
  texture,
  varying,
  vec2,
  vec3,
  vec4,
} from "../compose/tsl/nodes.ts";
import type { Chunk, Expr, FnDecl, Stmt, TslHints } from "./ir.ts";
import { Scope } from "./scope.ts";
import { ATTRIBUTES, UNIFORMS, VARYINGS } from "./schema.ts";

type Ctor = (...parts: (TslNode | number)[]) => TslNode;
const CTORS: Record<string, Ctor> = {
  float: float as Ctor,
  vec2,
  vec3,
  vec4,
  mat3,
};
const OPS: Record<string, string> = {
  "+": "add",
  "-": "sub",
  "*": "mul",
  "/": "div",
  "<": "lessThan",
  ">": "greaterThan",
  "<=": "lessThanEqual",
  ">=": "greaterThanEqual",
  "==": "equal",
  "!=": "notEqual",
  "&&": "and",
  "||": "or",
};
const SWIZZLE: Record<string, string> = { rgb: "xyz", rgba: "xyzw" };

/** a chain method by name (the surface in nodes.ts types the common ones) */
const call = (node: TslNode, name: string, args: unknown[]): TslNode =>
  (node as unknown as Record<string, (...a: unknown[]) => TslNode>)[name](
    ...args
  );

const isBool = (e: Expr): boolean =>
  e.k === "ref" && UNIFORMS[e.name]?.type === "bool";

/** what a material hands the lowering */
export interface TslEnv {
  eff: Features;
  /** bound uniform nodes by schema name (arrays: one node per element, or a uniform array node) */
  uniforms: Record<string, TslNode | TslNode[]>;
  /** uniforms whose value is fixed when the material is made (a ternary on one folds) */
  statics?: Record<string, boolean>;
  /** sampler uniforms: the texture a texture2D() on them samples */
  textures?: Record<string, unknown>;
  /** #ifdef names that are defined */
  defines?: Record<string, boolean>;
  /** builtins by GLSL name (position, uv, normal, modelMatrix…) */
  builtins: Record<string, () => TslNode>;
}

/** where a number literal sits decides its spelling in the graph */
type Slot = "recv" | "arg" | "free";

/** one material's lowering: varyings shared across both stages */
export class TslLowering {
  readonly env: TslEnv;
  private readonly varyings = new Map<string, TslNode>();
  private readonly fns = new Map<string, (...a: TslNode[]) => TslNode>();
  private readonly fnDecls = new Map<string, FnDecl>();
  /** what the stages wrote to gl_Position / gl_FragColor */
  position: TslNode | null = null;
  color: TslNode | null = null;
  alpha: { e: Expr; scope: Scope } | null = null;

  constructor(env: TslEnv) {
    this.env = env;
  }

  /** run one stage's chosen chunks (declared functions first) */
  stage(chunks: Chunk[]): Scope {
    const scope = new Scope(null);
    for (const chunk of chunks.filter((c) => gateOn(c, this.env.eff))) {
      for (const d of chunk.decl ?? []) {
        if (d.k === "fn") {
          this.fnDecls.set(d.fn.name, d.fn);
        }
      }
      this.run(chunk.ops ?? [], scope, chunk.tsl ?? {});
    }
    return scope;
  }

  /**
   * The alpha of the chosen chunks' last gl_FragColor, known at mint: a
   * bare uniform is its node, anything else a deferred Fn that reads the
   * fragment stage's locals once the colour graph has built them.
   */
  alphaNode(chunks: Chunk[]): TslNode {
    const writes = chunks
      .filter((c) => gateOn(c, this.env.eff))
      .flatMap((c) => c.ops ?? [])
      .filter(
        (s): s is Extract<Stmt, { k: "set" }> =>
          s.k === "set" && s.to.k === "ref" && s.to.name === "gl_FragColor"
      );
    const last = writes.at(-1)?.v;
    const a = last?.k === "call" ? last.args[1] : undefined;
    if (a?.k === "ref" && !Array.isArray(this.env.uniforms[a.name])) {
      const node = this.env.uniforms[a.name];
      if (node) {
        return node as TslNode;
      }
    }
    return Fn(() => {
      const { alpha } = this;
      if (!alpha) {
        throw new Error("tsl: the fragment stage wrote no gl_FragColor");
      }
      return this.expr(alpha.e, alpha.scope, "recv");
    })();
  }

  private varying(name: string): TslNode {
    const hit = this.varyings.get(name);
    if (hit) {
      return hit;
    }
    const def = VARYINGS[name];
    const init =
      def.init.length === 1
        ? float(def.init[0])
        : CTORS[def.type](...def.init.map((v) => v + 0));
    let node = varying(init) as TslNode;
    if (def.flat) {
      node = node.setInterpolation("flat");
    }
    this.varyings.set(name, node);
    return node;
  }

  private fn(name: string): ((...a: TslNode[]) => TslNode) | null {
    const hit = this.fns.get(name);
    if (hit) {
      return hit;
    }
    const decl = this.fnDecls.get(name);
    if (!decl) {
      return null;
    }
    const made = Fn((args: TslNode[]) => {
      const scope = new Scope(null);
      for (const [i, [, p]] of decl.params.entries()) {
        scope.set(p, args[i]);
      }
      return this.run(decl.body, scope, {});
    }) as unknown as (...a: TslNode[]) => TslNode;
    // TSL's Fn reads its call arguments as nodes; an array is not one
    const wrapped = (...a: TslNode[]) =>
      (made as unknown as (...args: TslNode[]) => TslNode)(...a);
    this.fns.set(name, wrapped);
    return wrapped;
  }

  private ref(name: string, scope: Scope): TslNode {
    const local = scope.get(name);
    if (local !== undefined) {
      return local;
    }
    const u = this.env.uniforms[name];
    if (u !== undefined) {
      if (Array.isArray(u)) {
        throw new Error(`tsl: ${name} is per-element; index it`);
      }
      return u;
    }
    if (VARYINGS[name]) {
      return this.varying(name);
    }
    if (ATTRIBUTES[name]) {
      return attribute(name, ATTRIBUTES[name]);
    }
    const builtin = this.env.builtins[name];
    if (builtin) {
      return builtin();
    }
    throw new Error(`tsl: nothing named ${name}`);
  }

  /** an expression read as a condition */
  private cond(e: Expr, scope: Scope): TslNode {
    if (e.k === "paren") {
      return this.cond(e.e, scope);
    }
    if (isBool(e)) {
      return this.expr(e, scope, "recv").greaterThan(0.5);
    }
    if (e.k === "un" && e.op === "!" && isBool(e.a)) {
      return this.expr(e.a, scope, "recv").lessThan(0.5);
    }
    return this.expr(e, scope, "recv");
  }

  expr(e: Expr, scope: Scope, slot: Slot): TslNode {
    switch (e.k) {
      case "num": {
        const v = Number(e.text);
        return (slot === "arg" ? v : float(v)) as TslNode;
      }
      case "ref":
        return this.ref(e.name, scope);
      case "paren":
        return this.expr(e.e, scope, slot);
      case "hold":
        return this.expr(e.e, scope, "recv").toVar(e.name);
      case "bin":
        return this.bin(e, scope);
      case "un":
        if (e.op === "!") {
          return this.cond(e, scope);
        }
        return this.expr(e.a, scope, "recv").mul(-1.0);
      case "swz":
        return (
          this.expr(e.e, scope, "recv") as unknown as Record<string, TslNode>
        )[SWIZZLE[e.s] ?? e.s];
      case "idx":
        return this.index(e, scope);
      case "tern":
        return this.ternary(e, scope, slot);
      case "call":
        return this.callExpr(e, scope);
      default:
        throw new Error("tsl: unknown expression");
    }
  }

  private bin(e: Extract<Expr, { k: "bin" }>, scope: Scope): TslNode {
    if (e.op === "&&" || e.op === "||") {
      return call(this.cond(e.a, scope), OPS[e.op], [this.cond(e.b, scope)]);
    }
    return call(this.expr(e.a, scope, "recv"), OPS[e.op], [
      this.expr(e.b, scope, "arg"),
    ]);
  }

  private index(e: Extract<Expr, { k: "idx" }>, scope: Scope): TslNode {
    const base = e.e.k === "ref" ? this.env.uniforms[e.e.name] : undefined;
    if (Array.isArray(base)) {
      if (e.i.k !== "num") {
        throw new Error("tsl: per-element arrays take constant indices");
      }
      return base[Number(e.i.text)];
    }
    return this.expr(e.e, scope, "recv").element(this.expr(e.i, scope, "arg"));
  }

  private ternary(
    e: Extract<Expr, { k: "tern" }>,
    scope: Scope,
    slot: Slot
  ): TslNode {
    const c = e.c.k === "paren" ? e.c.e : e.c;
    const fixed = c.k === "ref" ? this.env.statics?.[c.name] : undefined;
    if (fixed !== undefined) {
      return this.expr(fixed ? e.a : e.b, scope, slot);
    }
    return select(
      this.cond(e.c, scope),
      this.expr(e.a, scope, "free"),
      this.expr(e.b, scope, "free")
    );
  }

  private callExpr(e: Extract<Expr, { k: "call" }>, scope: Scope): TslNode {
    const ctor = CTORS[e.fn];
    if (ctor) {
      return ctor(
        ...e.args.map((a) =>
          a.k === "num" ? Number(a.text) : this.expr(a, scope, "recv")
        )
      );
    }
    if (e.fn === "int") {
      return this.expr(e.args[0], scope, "recv").floor().toInt();
    }
    if (e.fn === "mix") {
      const [a, b, t] = e.args.map((x) => this.expr(x, scope, "free"));
      return mix(a, b, t);
    }
    if (e.fn === "texture2D") {
      const [sampler, uv] = e.args;
      const tex =
        sampler.k === "ref" ? this.env.textures?.[sampler.name] : undefined;
      return texture(
        (tex ?? null) as Parameters<typeof texture>[0],
        this.expr(uv, scope, "recv")
      ) as TslNode;
    }
    const user = this.fn(e.fn);
    if (user) {
      return user(...e.args.map((a) => this.expr(a, scope, "recv")));
    }
    const [first, ...rest] = e.args;
    return call(
      this.expr(first, scope, "recv"),
      e.fn,
      rest.map((a) => this.expr(a, scope, "arg"))
    );
  }

  /** run statements; a return's value comes back (function bodies) */
  run(list: Stmt[], scope: Scope, hints: TslHints): TslNode {
    let ret: TslNode = null as unknown as TslNode;
    for (const s of list) {
      switch (s.k) {
        case "let":
          this.declare(s, scope, hints);
          break;
        case "set":
          this.set(s, scope, hints);
          break;
        case "if":
          this.branch(s, scope, hints);
          break;
        case "ret":
          if (s.e) {
            ret = this.expr(s.e, scope, "recv");
          }
          break;
        case "ifdef":
          this.run(this.env.defines?.[s.name] ? s.body : s.else, scope, hints);
          break;
        case "gated":
          if (gateOn(s.gate, this.env.eff)) {
            this.run(s.body, scope, hints);
          }
          break;
        case "alt":
          s.tsl(scope.api((name) => this.ref(name, scope)));
          break;
        default:
          throw new Error(`tsl: no lowering for a ${s.k} statement`);
      }
    }
    return ret;
  }

  private declare(
    s: Extract<Stmt, { k: "let" }>,
    scope: Scope,
    hints: TslHints
  ) {
    const node = s.init ? this.expr(s.init, scope, "free") : CTORS[s.ty]();
    scope.set(
      s.name,
      hints.bind?.includes(s.name)
        ? node
        : node.toVar(hints.names?.[s.name] ?? s.name)
    );
  }

  private branch(s: Extract<Stmt, { k: "if" }>, scope: Scope, hints: TslHints) {
    const [only] = s.body;
    if (s.body.length === 1 && only.k === "discard" && !s.else) {
      this.cond(s.c, scope).discard();
      return;
    }
    const chain = If(this.cond(s.c, scope), () => {
      this.run(s.body, new Scope(scope), hints);
    });
    const other = s.else;
    if (other) {
      chain.Else(() => {
        this.run(other, new Scope(scope), hints);
      });
    }
  }

  private set(s: Extract<Stmt, { k: "set" }>, scope: Scope, hints: TslHints) {
    const { to } = s;
    if (to.k === "ref" && to.name === "gl_Position") {
      this.position = this.expr(s.v, scope, "recv");
      return;
    }
    if (to.k === "ref" && to.name === "gl_FragColor") {
      if (s.v.k !== "call" || s.v.fn !== "vec4" || s.v.args.length !== 2) {
        throw new Error("tsl: gl_FragColor takes vec4(colour, alpha)");
      }
      this.color = this.expr(s.v.args[0], scope, "recv");
      this.alpha = { e: s.v.args[1], scope };
      return;
    }
    const fresh = to.k === "ref" ? hints.rebind?.[to.name] : undefined;
    if (fresh && to.k === "ref") {
      scope.set(to.name, this.expr(s.v, scope, "free").toVar(fresh));
      return;
    }
    const target = this.expr(to, scope, "recv");
    if (s.op === "=") {
      target.assign(this.expr(s.v, scope, "free"));
      return;
    }
    const op = OPS[s.op.slice(0, 1)];
    target.assign(
      call(this.expr(to, scope, "recv"), op, [this.expr(s.v, scope, "arg")])
    );
  }
}
