import * as THREE from 'three';

export function locator(size) {
  const marker = new THREE.Group();
  const gold = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.37, 0.21) });
  const outline = new THREE.Mesh(new THREE.TorusGeometry(size, 0.113, 6, 64), gold);
  outline.rotation.x = Math.PI / 2;
  const scale = 4.4 / size;
  const spike = new THREE.Mesh(new THREE.OctahedronGeometry(1), gold);
  spike.scale.set(0.68 * scale, 1.36 * scale, 0.68 * scale);
  spike.position.set(0, 7, 0);
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(1.2, 2.9, 27, 18, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffc356,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.19,
      depthWrite: false,
    }),
  );
  beacon.position.y = 12.5;
  marker.add(outline, spike, beacon);
  return { marker, outline, spike, beacon };
}
