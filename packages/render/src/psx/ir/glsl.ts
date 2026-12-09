// The GLSL lowering: prints the IR back as GLSL text, every number and
// parenthesis as the chunk's source wrote it, and assembles a program from
// the chunks whose gates the feature set opens (declarations in list
// order, then main from the chunks' statements in list order).
import type { BlitFeatures, Features } from "../core/features.ts";
import { effectiveFeatures, gateOn } from "../core/features.ts";
import type { Chunk, Decl, Expr, Stmt } from "./ir.ts";
import { ATTRIBUTES, UNIFORMS, VARYINGS } from "./schema.ts";

export type Stage = "vertex" | "fragment";
type Eff = Features | BlitFeatures;

export function expr(e: Expr): string {
  switch (e.k) {
    case "num":
      return e.text;
    case "ref":
      return e.name;
    case "bin":
      return `${expr(e.a)} ${e.op} ${expr(e.b)}`;
    case "un":
      return `${e.op}${expr(e.a)}`;
    case "call":
      return `${e.fn}(${e.args.map(expr).join(", ")})`;
    case "swz":
      return `${expr(e.e)}.${e.s}`;
    case "idx":
      return `${expr(e.e)}[${expr(e.i)}]`;
    case "tern":
      return `${expr(e.c)} ? ${expr(e.a)} : ${expr(e.b)}`;
    case "paren":
      return `(${expr(e.e)})`;
    case "hold":
      return expr(e.e);
    default:
      throw new Error("glsl: unknown expression");
  }
}

const simple = (s: Stmt, eff: Eff): string => stmts([s], eff).join(" ");
const block = (list: Stmt[], eff: Eff): string[] =>
  stmts(list, eff).map((line) => `  ${line}`);

function ifLines(s: Extract<Stmt, { k: "if" }>, eff: Eff): string[] {
  const head = `if (${expr(s.c)})`;
  if (!s.brace) {
    const out = [`${head} ${stmts(s.body, eff).join(" ")}`];
    if (s.else) {
      const [first, ...rest] = stmts(s.else, eff);
      out.push(`else ${first}`, ...rest);
    }
    return out;
  }
  const out = [`${head} {`, ...block(s.body, eff)];
  if (!s.else) {
    out.push("}");
    return out;
  }
  const [only] = s.else;
  if (s.else.length === 1 && only.k === "if" && only.brace) {
    const chained = ifLines(only, eff);
    out.push(`} else ${chained[0]}`, ...chained.slice(1));
    return out;
  }
  out.push("} else {", ...block(s.else, eff), "}");
  return out;
}

function lines(s: Stmt, eff: Eff): string[] {
  switch (s.k) {
    case "let": {
      const init = s.init ? ` = ${expr(s.init)}` : "";
      return [`${s.konst ? "const " : ""}${s.ty} ${s.name}${init};`];
    }
    case "set":
      return [
        s.op === "++"
          ? `${expr(s.to)}++;`
          : `${expr(s.to)} ${s.op} ${expr(s.v)};`,
      ];
    case "if":
      return ifLines(s, eff);
    case "discard":
      return ["discard;"];
    case "ret":
      return [s.e ? `return ${expr(s.e)};` : "return;"];
    case "for": {
      const init = simple(s.init, eff).replace(/;$/, "");
      const step = simple(s.step, eff).replace(/;$/, "");
      return [
        `for (${init}; ${expr(s.c)}; ${step}) {`,
        ...block(s.body, eff),
        "}",
      ];
    }
    case "ifdef":
      return [
        `#ifdef ${s.name}`,
        ...stmts(s.body, eff),
        ...(s.else.length > 0 ? ["#else", ...stmts(s.else, eff)] : []),
        "#endif",
      ];
    case "gated":
      return gateOn(s.gate, eff) ? stmts(s.body, eff) : [];
    case "alt":
      return s.glsl.trim().split("\n");
    default:
      throw new Error("glsl: unknown statement");
  }
}

export function stmts(list: Stmt[], eff: Eff): string[] {
  return list.flatMap((s) => lines(s, eff));
}

/** one declaration as the given stage reads it */
export function decl(d: Decl, stage: Stage, eff: Eff): string {
  if (d.k === "raw") {
    return d.text.trim();
  }
  if (d.k === "fn") {
    const { ret, name, params, body, inline } = d.fn;
    const args = params.map(([ty, n]) => `${ty} ${n}`).join(", ");
    if (inline) {
      return `${ret} ${name}(${args}) { ${stmts(body, eff).join(" ")} }`;
    }
    return [`${ret} ${name}(${args}) {`, ...block(body, eff), "}"].join("\n");
  }
  const u = UNIFORMS[d.name];
  if (u) {
    return `uniform ${u.type} ${d.name}${u.n ? `[${u.n}]` : ""};`;
  }
  const v = VARYINGS[d.name];
  if (v) {
    if (!v.flat) {
      return `varying ${v.type} ${d.name};`;
    }
    return `flat ${stage === "vertex" ? "out" : "in"} ${v.type} ${d.name};`;
  }
  const a = ATTRIBUTES[d.name];
  if (a) {
    return `attribute ${a} ${d.name};`;
  }
  throw new Error(`glsl: ${d.name} is not in the schema`);
}

/** a whole program: the head's uniforms, the chosen chunks' declarations, then main */
export function assemble(
  head: string[],
  chunks: Chunk[],
  features: Eff,
  stage: Stage
): string {
  const eff = effectiveFeatures(features as Features);
  const chosen = chunks.filter((c) => gateOn(c, eff));
  const decls = [
    ...head.map((name) => decl({ k: "name", name }, stage, eff)),
    ...chosen.flatMap((c) => (c.decl ?? []).map((d) => decl(d, stage, eff))),
  ];
  const body = chosen
    .flatMap((c) => stmts(c.ops ?? [], eff))
    .map((line) => `  ${line}`);
  return `${decls.join("\n")}\nvoid main() {\n${body.join("\n")}\n}`;
}
