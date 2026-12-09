// The props strewn about the level: things to knock about (pots), and things to smash (pumpkins, urns,
// more pots, small crates and barrels), and the smashables in the keep.
import type { Site } from "@df/runtime/world/site.ts";
import { crate, barrel } from "../shared/furniture.ts";
import { FLIGHTS } from "./terrain.ts";
import { KEEP_Y } from "../../content/heights.ts";

export function knockAbout(site: Site) {
  const { world } = site;
  // things to knock about: earthenware pots, a leather ball, a stack of small crates, barrels adrift
  for (const [x, z] of [
    [-13.0, -16.0],
    [5.7, -16.3],
    [-13.9, -11.4],
    [-4.7, -6.8],
    [22.2, -11.2],
    [0.7, 11.6],
    [-14.1, -12.2],
    [-33.6, -6.0],
    [-33.4, -10.9],
    [12, -45],
    [-13, -60],
  ]) {
    site.props.push({ kind: "pot", x, y: world.H(x, z), z });
  }
  // things to smash: pumpkins by the houses, the stall, the graveyard and the mill; urns on the stair's landings,
  // in the courtyard, the great hall and the crypt; more pots, small crates and barrels
  for (const [x, z, scale] of [
    [-13.2, -15.8, 1],
    [-12.5, -16.3, 0.75],
    [-16.2, -13.4, 1.1],
    [-8.9, -5.3, 0.9],
    [-31.6, -12.9, 1],
    [-36.2, -1.9, 1.2],
    [-33.2, -3.4, 0.8],
    [21.6, -15.0, 1],
    [22.8, -15.9, 0.8],
    [8.8, 12.6, 1],
    [-20.8, 6.0, 0.9],
    [-26.5, -14.2, 1.1],
  ]) {
    site.props.push({ kind: "pumpkin", x, y: world.H(x, z), z, s: scale });
  }
  for (let i = 0; i < 2; i += 1) {
    const y = FLIGHTS[i].y1,
      landingZ0 = FLIGHTS[i + 1].z0,
      landingZ1 = FLIGHTS[i].z1;
    for (const sideX of [-1, 1]) {
      for (const z of [landingZ0 + 0.45, landingZ1 - 0.45]) {
        site.props.push({ kind: "urn", x: sideX * 3.15, y, z });
      }
    }
  } // in front of the landing piers
}

export function urnsPotsCrates(site: Site, { deck }: { deck: number }) {
  const { world } = site;
  for (const [x, z, y] of [
    [10, -69.8, KEEP_Y],
    [-10, -69.8, KEEP_Y],
    [13.2, -69.8, KEEP_Y],
    [-13.2, -69.8, KEEP_Y],
    [4.2, -103.0, KEEP_Y + 0.6],
    [-4.2, -103.0, KEEP_Y + 0.6],
    [9.4, -88.5, KEEP_Y],
    [-9.7, -86.4, KEEP_Y],
    [9.4, -100.5, KEEP_Y],
    [-9.7, -101.4, KEEP_Y],
  ]) {
    site.props.push({ kind: "urn", x, y, z });
  }
  for (const [x, z] of [
    [-34.0, -11.2],
    [-34.0, -4.8],
  ]) {
    site.props.push({ kind: "urn", x, y: world.H(x, z), z });
  }
  for (const [x, z] of [
    [5.4, -17.6],
    [-5.4, -17.4],
    [5.4, -22.6],
    [-5.4, -22.8],
  ]) {
    site.props.push({ kind: "pot", x, y: 1.0, z });
  }
  for (const [x, z] of [
    [6.6, 26.6],
    [-2.8, 26.4],
  ]) {
    site.props.push({ kind: "pot", x, y: deck, z });
  }
  for (const [x, y, z, scale] of [
    [-4.6, 1.0, -7.0, 0.6],
    [-4.15, 1.0, -5.9, 0.5],
    [3.4, deck, 26.4, 0.6],
    [13.8, KEEP_Y, -73.8, 0.6],
    [-13.8, KEEP_Y, -73.8, 0.6],
    [-14.4, KEEP_Y, -74.6, 0.5],
    [9.0, 1.0, -16.6, 0.6],
  ]) {
    crate(site.props, x, y, z, scale);
  }
}

export function barrelsBallStack(site: Site) {
  for (const [x, y, z] of [
    [10.0, 1.0, -16.9],
    [-15.5, KEEP_Y, -90.5],
    [17.6, KEEP_Y, -70.8],
  ]) {
    barrel(site.props, x, y, z);
  }
  site.props.push({
    kind: "ball",
    x: -2.5,
    y: 1.05,
    z: 2.4,
    r: 0.17,
    tile: "ball2",
    mass: 0.45,
    restitution: 0.6,
  });
  for (const [col, tier, row] of [
    [0, 0, 0],
    [1, 0, 0],
    [2, 0, 0],
    [0.5, 1, 0],
    [1.5, 1, 0],
    [1, 2, 0],
    [0.5, 0, 1],
    [1.5, 0, 1],
    [1, 1, 1],
  ]) {
    site.props.push({
      kind: "crate",
      x: 5.8 + col * 0.62,
      y: 1.0 + tier * 0.6,
      z: 1.6 + row * 0.62,
      s: 0.6,
    });
  }
}

export function driftAndStores(site: Site) {
  for (const [x, z] of [
    [8.5, 21],
    [-2.5, 20.5],
    [11, 26],
  ]) {
    site.props.push({ kind: "barrel", x, y: -0.5, z });
  }
  for (const [x, z, scale] of [
    [-16.5, -84.5, 0.9],
    [-15.6, -84.6, 0.8],
    [-16.1, -84.5 + 0.0, 0.7],
    [18.6, -84.4, 1.0],
    [17.7, -84.6, 0.8],
  ]) {
    crate(site.props, x, KEEP_Y + (scale === 0.7 ? 0.9 : 0), z, scale);
  }
  for (const [x, z] of [
    [-14.6, -84.6],
    [-13.8, -83.6],
    [16.6, -84.6],
  ]) {
    barrel(site.props, x, KEEP_Y, z);
  }
}
