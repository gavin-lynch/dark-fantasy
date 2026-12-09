// A jointed model: joints are Groups hung off one another by name, and each
// part is a Mesh on its joint. The root carries the whole model (place, turn,
// scale it); the body joint under it is what bobs and sways — or, with no
// body layer, the root itself takes the parts (a rigid trinket).
import * as THREE from "three";

export function jointRig({ bodyLayer = true } = {}) {
  const root = new THREE.Group();
  let body = root;
  if (bodyLayer) {
    body = new THREE.Group();
    root.add(body);
  }
  const joints: Record<string, THREE.Object3D> = { body },
    parts: THREE.Object3D[] = [];
  /** a joint at (x, y, z) on its parent, under its own name */
  const joint = (
    name: string,
    parent: string,
    x: number,
    y: number,
    z: number
  ) => {
    const node = new THREE.Group();
    node.position.set(x, y, z);
    joints[parent].add(node);
    joints[name] = node;
    return node;
  };
  /** a mesh at (x, y, z) on a joint */
  const part = (
    jointName: string,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x = 0,
    y = 0,
    z = 0
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    joints[jointName].add(mesh);
    parts.push(mesh);
    return mesh;
  };
  return { root, body, J: joints, parts, joint, part };
}
