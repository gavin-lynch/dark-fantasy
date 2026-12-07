// The shader IR: one description of a shader's maths that both backends
// lower (glsl.ts prints it, tsl.ts builds node graphs from it). Chunks are
// written in a small GLSL-shaped source language and parsed here into the
// tree; the tree keeps what the source wrote (number spellings, every
// parenthesis) so the GLSL printer reproduces the source exactly, while the
// TSL lowering reads only the structure.
import type { Gate } from "../core/features.ts";

export type Expr =
  /** a number, spelled as written ("0.0", "1e-10"); int when it has no point or exponent */
  | { k: "num"; text: string; int: boolean }
  /** a name: a local, uniform, varying, attribute, builtin or function */
  | { k: "ref"; name: string }
  | { k: "bin"; op: string; a: Expr; b: Expr }
  /** prefix "-" or "!" */
  | { k: "un"; op: "-" | "!"; a: Expr }
  | { k: "call"; fn: string; args: Expr[] }
  | { k: "swz"; e: Expr; s: string }
  | { k: "idx"; e: Expr; i: Expr }
  | { k: "tern"; c: Expr; a: Expr; b: Expr }
  /** parentheses the source wrote (structure already lives in the tree) */
  | { k: "paren"; e: Expr }
  /** hold(e, name): the TSL graph keeps e in a variable of that name; GLSL prints e */
  | { k: "hold"; e: Expr; name: string };

/** what the TSL backend does differently from the GLSL at a statement */
export interface TslHints {
  /** a local's TSL variable name, when it differs from the GLSL one */
  names?: Record<string, string>;
  /** locals the TSL graph binds as plain expressions (no variable) */
  bind?: string[];
  /** assignments to these locals become a fresh TSL variable of the given name */
  rebind?: Record<string, string>;
}

export type Stmt =
  | { k: "let"; ty: string; name: string; init: Expr | null; konst: boolean }
  | { k: "set"; to: Expr; op: string; v: Expr }
  | { k: "if"; c: Expr; body: Stmt[]; else: Stmt[] | null; brace: boolean }
  | { k: "discard" }
  | { k: "ret"; e: Expr | null }
  | { k: "for"; init: Stmt; c: Expr; step: Stmt; body: Stmt[] }
  /** #ifdef NAME … #else … #endif */
  | { k: "ifdef"; name: string; body: Stmt[]; else: Stmt[] }
  /** statements only a feature set with this gate open assembles */
  | { k: "gated"; gate: Gate; body: Stmt[] }
  /** a statement whose two lowerings deliberately differ: GLSL text, and a TSL builder */
  | { k: "alt"; glsl: string; tsl: (scope: TslScope) => void };

/** the TSL lowering's view of the names in scope, for an alt's builder */
export interface TslScope {
  get: (name: string) => unknown;
  set: (name: string, node: unknown) => void;
}

export interface FnDecl {
  ret: string;
  name: string;
  params: [string, string][];
  body: Stmt[];
  /** written on one line (the GLSL prints it back that way) */
  inline?: boolean;
}

/** a top-of-shader declaration: a schema entry by name, a function, or raw text */
export type Decl =
  | { k: "name"; name: string }
  | { k: "fn"; fn: FnDecl }
  | { k: "raw"; text: string };

/** one chunk: its gate, what it declares, and its slice of main */
export interface Chunk extends Gate {
  id: string;
  decl?: Decl[];
  ops?: Stmt[];
  tsl?: TslHints;
}

// ---------- the source language ----------

const TYPES = new Set([
  "void",
  "bool",
  "int",
  "float",
  "vec2",
  "vec3",
  "vec4",
  "ivec2",
  "mat3",
  "mat4",
]);

interface Tok {
  t: "num" | "id" | "op" | "pp";
  v: string;
}

const TOKEN =
  /\s*(?:(?<pp>#[^\n]*)|(?<num>(?:\d+\.\d*|\.\d+|\d+)(?:[eE][-+]?\d+)?)|(?<id>[A-Za-z_$]\w*)|(?<op>==|!=|<=|>=|&&|\|\||\+\+|\+=|-=|\*=|\/=|[-+*/<>=!?:;,.(){}[\]]))/y;

function tokenize(src: string): Tok[] {
  const text = src.replace(/\/\/[^\n]*/g, "");
  const toks: Tok[] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.length) {
    if (/^\s*$/.test(text.slice(TOKEN.lastIndex))) {
      break;
    }
    const at = TOKEN.lastIndex;
    const g = TOKEN.exec(text)?.groups;
    if (!g) {
      throw new Error(`ir: cannot read "${text.slice(at, at + 24)}"`);
    }
    if (g.pp !== undefined) {
      toks.push({ t: "pp", v: g.pp.trim() });
    } else if (g.num !== undefined) {
      toks.push({ t: "num", v: g.num });
    } else if (g.id === undefined) {
      toks.push({ t: "op", v: g.op });
    } else {
      toks.push({ t: "id", v: g.id });
    }
  }
  return toks;
}

const BIN: [string[], number][] = [
  [["||"], 1],
  [["&&"], 2],
  [["==", "!="], 3],
  [["<", ">", "<=", ">="], 4],
  [["+", "-"], 5],
  [["*", "/"], 6],
];
const PREC = new Map(BIN.flatMap(([list, p]) => list.map((o) => [o, p])));

class Parser {
  private i = 0;
  private readonly toks: Tok[];
  private readonly slots: Record<string, Stmt[]>;

  constructor(src: string, slots: Record<string, Stmt[]> = {}) {
    this.toks = tokenize(src);
    this.slots = slots;
  }

  done() {
    return this.i >= this.toks.length;
  }
  private peek(o = 0): Tok | undefined {
    return this.toks[this.i + o];
  }
  private is(v: string, o = 0) {
    return this.peek(o)?.v === v;
  }
  private take(v?: string): Tok {
    const tok = this.toks[this.i];
    if (!tok || (v !== undefined && tok.v !== v)) {
      throw new Error(
        `ir: expected ${v ?? "a token"}, found ${tok?.v ?? "the end"}`
      );
    }
    this.i += 1;
    return tok;
  }

  expr(min = 0): Expr {
    let left = this.unary();
    let tok = this.peek();
    while (tok) {
      if (tok.v === "?" && min === 0) {
        this.take("?");
        const a = this.expr();
        this.take(":");
        const b = this.expr();
        left = { k: "tern", c: left, a, b };
      } else {
        const p = tok.t === "op" ? PREC.get(tok.v) : undefined;
        if (p === undefined || p <= min) {
          return left;
        }
        this.take();
        left = { k: "bin", op: tok.v, a: left, b: this.expr(p) };
      }
      tok = this.peek();
    }
    return left;
  }

  private unary(): Expr {
    if (this.is("-") || this.is("!")) {
      const op = this.take().v as "-" | "!";
      return { k: "un", op, a: this.unary() };
    }
    return this.postfix(this.primary());
  }

  private primary(): Expr {
    const tok = this.take();
    if (tok.t === "num") {
      return { k: "num", text: tok.v, int: !/[.eE]/.test(tok.v) };
    }
    if (tok.v === "(") {
      const e = this.expr();
      this.take(")");
      return { k: "paren", e };
    }
    if (tok.t !== "id") {
      throw new Error(`ir: unexpected ${tok.v}`);
    }
    if (this.is("(")) {
      this.take("(");
      const args: Expr[] = [];
      while (!this.is(")")) {
        args.push(this.expr());
        if (!this.is(")")) {
          this.take(",");
        }
      }
      this.take(")");
      if (tok.v === "hold") {
        const [e, name] = args;
        if (name?.k !== "ref") {
          throw new Error("ir: hold(e, name) wants a name");
        }
        return { k: "hold", e, name: name.name };
      }
      return { k: "call", fn: tok.v, args };
    }
    return { k: "ref", name: tok.v };
  }

  private postfix(e: Expr): Expr {
    let out = e;
    while (this.is(".") || this.is("[")) {
      if (this.take().v === ".") {
        out = { k: "swz", e: out, s: this.take().v };
      } else {
        const i = this.expr();
        this.take("]");
        out = { k: "idx", e: out, i };
      }
    }
    return out;
  }

  private block(): { body: Stmt[]; brace: boolean } {
    if (this.is("{")) {
      this.take("{");
      const body: Stmt[] = [];
      while (!this.is("}")) {
        body.push(...this.stmt());
      }
      this.take("}");
      return { body, brace: true };
    }
    return { body: this.stmt(), brace: false };
  }

  private simple(): Stmt {
    const konst = this.is("const");
    if (konst) {
      this.take("const");
    }
    const tok = this.peek();
    if (tok?.t === "id" && TYPES.has(tok.v) && this.peek(1)?.t === "id") {
      const ty = this.take().v;
      const name = this.take().v;
      let init: Expr | null = null;
      if (this.is("=")) {
        this.take("=");
        init = this.expr();
      }
      return { k: "let", ty, name, init, konst };
    }
    const to = this.expr();
    if (this.is("++")) {
      this.take("++");
      return { k: "set", to, op: "++", v: to };
    }
    const op = this.take().v;
    return { k: "set", to, op, v: this.expr() };
  }

  stmt(): Stmt[] {
    const tok = this.peek() as Tok;
    if (tok.t === "pp") {
      return [this.ifdef()];
    }
    if (tok.v === "if") {
      this.take("if");
      this.take("(");
      const c = this.expr();
      this.take(")");
      const yes = this.block();
      let other: Stmt[] | null = null;
      if (this.is("else")) {
        this.take("else");
        other = this.block().body;
      }
      return [{ k: "if", c, body: yes.body, else: other, brace: yes.brace }];
    }
    if (tok.v === "for") {
      this.take("for");
      this.take("(");
      const init = this.simple();
      this.take(";");
      const c = this.expr();
      this.take(";");
      const step = this.simple();
      this.take(")");
      return [{ k: "for", init, c, step, body: this.block().body }];
    }
    if (tok.v.startsWith("$")) {
      this.take();
      this.take(";");
      const slot = this.slots[tok.v.slice(1)];
      if (!slot) {
        throw new Error(`ir: no slot ${tok.v}`);
      }
      return slot;
    }
    if (tok.v === "discard") {
      this.take("discard");
      this.take(";");
      return [{ k: "discard" }];
    }
    if (tok.v === "return") {
      this.take("return");
      const e = this.is(";") ? null : this.expr();
      this.take(";");
      return [{ k: "ret", e }];
    }
    const s = this.simple();
    this.take(";");
    return [s];
  }

  private ifdef(): Stmt {
    const head = this.take().v;
    const name = head.replace(/^#ifdef\s+/, "");
    const body: Stmt[] = [];
    const other: Stmt[] = [];
    let into = body;
    while (!this.is("#endif")) {
      if (this.is("#else")) {
        this.take();
        into = other;
      } else {
        into.push(...this.stmt());
      }
    }
    this.take("#endif");
    return { k: "ifdef", name, body, else: other };
  }

  fn(): FnDecl {
    const ret = this.take().v;
    const name = this.take().v;
    this.take("(");
    const params: [string, string][] = [];
    while (!this.is(")")) {
      params.push([this.take().v, this.take().v]);
      if (!this.is(")")) {
        this.take(",");
      }
    }
    this.take(")");
    return { ret, name, params, body: this.block().body };
  }
}

/** statements, from source; `$name;` splices in slots[name] */
export function ops(src: string, slots: Record<string, Stmt[]> = {}): Stmt[] {
  const p = new Parser(src, slots);
  const out: Stmt[] = [];
  while (!p.done()) {
    out.push(...p.stmt());
  }
  return out;
}

/** a function declaration, from source */
export function fn(src: string): Decl {
  const decl = new Parser(src).fn();
  return {
    k: "fn",
    fn: src.trim().includes("\n") ? decl : { ...decl, inline: true },
  };
}

/** schema entries (uniforms, varyings, attributes) declared by name */
export const names = (...list: string[]): Decl[] =>
  list.map((name) => ({ k: "name", name }));

/** declaration text passed through as written (preprocessor lines) */
export const raw = (text: string): Decl => ({ k: "raw", text });

/** statements under a feature gate of their own, inside a chunk's body */
export const gated = (gate: Gate, body: Stmt[]): Stmt => ({
  k: "gated",
  gate,
  body,
});

/** a statement lowered differently on purpose: the GLSL as written, the TSL by hand */
export const alt = (glsl: string, tsl: (scope: TslScope) => void): Stmt => ({
  k: "alt",
  glsl,
  tsl,
});
