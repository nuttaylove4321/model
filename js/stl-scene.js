import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { isUsableMesh } from './stl-utils.js';

const stlLoader = new STLLoader();

export function prepareStlGeometry(buffer) {
  const geometry = stlLoader.parse(buffer);
  geometry.rotateX(-Math.PI / 2);
  geometry.computeBoundingBox();
  const center = geometry.boundingBox.getCenter(new THREE.Vector3());
  geometry.translate(-center.x, -center.y, -center.z);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const position = geometry.attributes.position;
  const vertexCount = position?.count ?? 0;
  const sizeVector = geometry.boundingBox.getSize(new THREE.Vector3());
  const size = { x: sizeVector.x, y: sizeVector.y, z: sizeVector.z };
  const radius = geometry.boundingSphere?.radius ?? 0;

  if (!isUsableMesh({ vertexCount, boxSize: size, radius })) {
    geometry.dispose();
    throw new Error('ไฟล์ STL นี้ไม่มีรูปทรงที่อ่านได้ (อาจเสียหายหรือไม่สมบูรณ์)');
  }

  return {
    geometry,
    triangles: vertexCount / 3,
    size,
    radius,
  };
}

export function addStudioLights(scene) {
  scene.add(new THREE.HemisphereLight(0xdbeafe, 0x0b0f14, 1.0));

  const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
  keyLight.position.set(5, 8, 6);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0x2dd4bf, 0.85);
  fillLight.position.set(-6, -2, -4);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.9);
  rimLight.position.set(-4, 5, -6);
  scene.add(rimLight);
}

export function createModelMaterial() {
  return new THREE.MeshStandardMaterial({
    color: 0xd7e0ea,
    metalness: 0.15,
    roughness: 0.55,
  });
}

export function createGroundGrid(radius, minY) {
  const size = Math.max(radius * 3.2, 1);
  const helper = new THREE.GridHelper(size, 20, 0x2dd4bf, 0x3b4a5e);
  helper.material.transparent = true;
  helper.material.opacity = 0.32;
  helper.material.depthWrite = false;
  helper.position.y = minY - radius * 0.02;
  return helper;
}
