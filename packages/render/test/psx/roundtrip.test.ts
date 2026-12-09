// The round trips the pipeline leans on: the authored glTF slots back to the names the chunks read, the shader
// IR printed back as the GLSL it was parsed from, and the material options to the features they switch on.
import { expect, test } from "bun:test";
import * as THREE from "three";
import {
  renameAuthoredSlots,
  toAuthoredSlots,
} from "../../src/psx/context/gltf.ts";
import { decl, stmts } from "../../src/psx/ir/glsl.ts";
import { fn, ops } from "../../src/psx/ir/ir.ts";
import { DEFAULT_FEATURES } from "../../src/psx/core/features.ts";
import { deriveFeatures } from "../../src/psx/core/shared.ts";

test("authored slots: tile and fade go out as uv1/uv2/uv3 and come back the same", () => {
  const geometry = new THREE.BufferGeometry();
  const tile = new Float32Array([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]),
    fade = new Float32Array([3, 7]);
  geometry.setAttribute("tile", new THREE.BufferAttribute(tile.slice(), 4));
  geometry.setAttribute("fade", new THREE.BufferAttribute(fade.slice(), 1));
  toAuthoredSlots(geometry);
  expect(geometry.getAttribute("tile")).toBeUndefined();
  expect(geometry.getAttribute("fade")).toBeUndefined();
  for (const slot of ["uv1", "uv2", "uv3"]) {
    expect(geometry.getAttribute(slot).itemSize).toBe(2);
  }
  renameAuthoredSlots(geometry);
  expect(Array.from(geometry.getAttribute("tile").array)).toEqual(
    Array.from(tile)
  );
  expect(Array.from(geometry.getAttribute("fade").array)).toEqual(
    Array.from(fade)
  );
  expect(geometry.getAttribute("uv1")).toBeUndefined();
});

test("IR: statements print back as the GLSL they were parsed from", () => {
  const src = [
    "vec4 p = modelViewMatrix * vec4(position, 1.0);",
    "float d = max(0.0, dot(n, -uLightDir.xyz));",
    "vUv = uv * 2.0 + vec2(0.5, 0.25);",
    "gl_Position = projectionMatrix * p;",
  ];
  expect(stmts(ops(src.join("\n")), DEFAULT_FEATURES)).toEqual(src);
});

test("IR: a one-line function prints back inline", () => {
  const src = "float sq(float x) { return x * x; }";
  expect(decl(fn(src), "vertex", DEFAULT_FEATURES)).toBe(src);
});

test("deriveFeatures: each option switches on its feature, features have the last word", () => {
  expect(deriveFeatures({})).toEqual({});
  expect(deriveFeatures({ wave: 0 })).toEqual({});
  expect(
    deriveFeatures({ blend: "half", wave: 0.1, fade: true, alphaTest: 0 })
  ).toEqual({ blend: true, wave: true, fade: true, alphaTest: true });
  expect(deriveFeatures({ tile: true, features: { tile: false } })).toEqual({
    tile: false,
  });
});

test("paint helpers clamp, scale and mix in display values", async () => {
  const { mixHex, shadeHex, shadeRgb } = await import(
    "../../src/texture/paint.ts"
  );
  expect(shadeRgb("#808080", 4)).toBe("rgb(255,255,255)");
  expect(shadeRgb("#ff0000", 0.5)).toBe("rgb(127,0,0)");
  expect(shadeHex("#204060", 1)).toBe("#204060");
  expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
});
