// The TSL surface lopoly emits against. @types/three reshapes its TSL
// typings from release to release (r180's ShaderNodeObject, r186's
// Node<"vec3">), and lopoly ships source a host typechecks against its
// own @types/three — so this is the one module that touches three/tsl's
// declarations. Each export is the real TSL function, typed against the
// chain surface below; everything else in lopoly is checked against that.
import type * as THREE from "three/webgpu";
import * as T from "three/tsl";

/** The chain surface of a node expression: every member mirrors a
 * documented TSL chain method. */
export interface TslNode {
  abs: () => TslNode;
  add: (x: TslNode | number) => TslNode;
  and: (x: TslNode | boolean) => TslNode;
  assign: (x: TslNode | number) => TslNode;
  clamp: (a: TslNode | number, b: TslNode | number) => TslNode;
  div: (x: TslNode | number) => TslNode;
  discard: () => TslNode;
  dot: (x: TslNode) => TslNode;
  element: (i: TslNode | number) => TslNode;
  equal: (x: TslNode | number) => TslNode;
  floor: () => TslNode;
  fract: () => TslNode;
  greaterThan: (x: TslNode | number) => TslNode;
  length: () => TslNode;
  lessThan: (x: TslNode | number) => TslNode;
  max: (x: TslNode | number) => TslNode;
  mod: (x: TslNode | number) => TslNode;
  mul: (x: TslNode | number) => TslNode;
  normalize: () => TslNode;
  sample: (uv: TslNode) => TslNode;
  select: (ifTrue: TslNode, ifFalse: TslNode) => TslNode;
  setInterpolation: (t: string) => TslNode;
  sin: () => TslNode;
  sub: (x: TslNode | number) => TslNode;
  toInt: () => TslNode;
  toVar: (name?: string) => TslNode;
  readonly w: TslNode;
  readonly x: TslNode;
  readonly xy: TslNode;
  readonly xyz: TslNode;
  readonly yzx: TslNode;
  readonly zxy: TslNode;
  readonly zw: TslNode;
  readonly y: TslNode;
  readonly z: TslNode;
  readonly a: TslNode;
}

/** a uniform or texture node: a settable `.value` that propagates */
export interface TslUniform extends TslNode {
  value: unknown;
}

type NodeArg = TslNode | number;
type Unary = (x: NodeArg) => TslNode;
type Ctor = (...parts: NodeArg[]) => TslNode;
interface IfChain {
  ElseIf: (cond: TslNode, body: () => void) => IfChain;
  Else: (body: () => void) => void;
}
const typed = <F>(f: unknown) => f as F;

/** hand an expression to a node material's slot (vertexNode, colorNode…),
 * typed as whatever the host's @types/three says that slot holds */
export function setNode<M extends object, K extends keyof M>(
  mat: M,
  slot: K,
  node: TslNode
): void {
  mat[slot] = node as unknown as M[K];
}

export const Fn = typed<
  (body: (...args: never[]) => unknown) => (...args: unknown[]) => TslNode
>(T.Fn);
export const If = typed<(cond: TslNode, body: () => void) => IfChain>(T.If);

export const float = typed<(x: NodeArg | boolean) => TslNode>(T.float);
export const vec2 = typed<Ctor>(T.vec2);
export const vec3 = typed<Ctor>(T.vec3);
export const vec4 = typed<Ctor>(T.vec4);
export const mat3 = typed<Ctor>(T.mat3);
export const array = typed<(values: TslNode[]) => TslNode>(T.array);

export const sin = typed<Unary>(T.sin);
export const cos = typed<Unary>(T.cos);
export const exp = typed<Unary>(T.exp);
export const fract = typed<Unary>(T.fract);
export const length = typed<Unary>(T.length);
export const dot = typed<(a: NodeArg, b: NodeArg) => TslNode>(T.dot);
export const step = typed<(edge: NodeArg, x: NodeArg) => TslNode>(T.step);
export const mix = typed<(a: NodeArg, b: NodeArg, t: NodeArg) => TslNode>(
  T.mix
);
export const smoothstep = typed<
  (lo: NodeArg, hi: NodeArg, x: NodeArg) => TslNode
>(T.smoothstep);
export const select = typed<(cond: TslNode, a: NodeArg, b: NodeArg) => TslNode>(
  T.select
);

export const uniform = typed<(value: unknown, type?: string) => TslUniform>(
  T.uniform
);
export const uniformArray = typed<
  (values: unknown[], type?: string) => TslNode
>(T.uniformArray);
export const attribute = typed<(name: string, type?: string) => TslNode>(
  T.attribute
);
export const varying = typed<(node: NodeArg, name?: string) => TslNode>(
  T.varying
);
export const buffer = typed<
  (array: ArrayLike<number>, type: string, count: number) => TslNode
>(T.buffer);
export const texture = typed<
  (tex: THREE.Texture | null, uv?: TslNode) => TslUniform
>(T.texture);
export const uv = typed<(index?: number) => TslNode>(T.uv);

export const cameraProjectionMatrix = typed<TslNode>(T.cameraProjectionMatrix);
export const cameraViewMatrix = typed<TslNode>(T.cameraViewMatrix);
export const instanceIndex = typed<TslNode>(T.instanceIndex);
export const modelWorldMatrix = typed<TslNode>(T.modelWorldMatrix);
export const positionGeometry = typed<TslNode>(T.positionGeometry);
export const screenCoordinate = typed<TslNode>(T.screenCoordinate);
export const viewportSize = typed<TslNode>(T.viewportSize);
