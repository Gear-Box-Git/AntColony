// Shared soft-clay look: saturated colours, gentle gloss, painted-toy shapes.
import * as THREE from 'three';
export const PAL = {
  ant: 0xc9202c, antDark: 0x8a1524, limb: 0x4a1a22, eye: 0xfff6e6, pupil: 0x140a10,
  grassA: 0x1f9e57, grassB: 0x39b54a, grassC: 0x7ed957, ground: 0x3fae6b, groundDark: 0x2a8f5a,
  soilTop: 0xd9583a, soilMid: 0xa5303f, soilLow: 0x5a2348, room: 0xf08a4b, rim: 0xffb27a, root: 0xf3dfa8,
  cream: 0xfff6ec, ink: 0x3b1024, gather: 0xffcf1f, guard: 0xff5d8f, dig: 0x35cdbb, keep: 0xc3b2ff,
  mush: 0x4fe0dc, dew: 0xffb21a, cookie: 0xd99a4e, berry: 0xe5203f, acorn: 0xa8672a, blue: 0x2f55e8, purple: 0x5a35a8,
};
const cache = new Map();
export function clay(color, o = {}) {
  const k = color + JSON.stringify(o); if (cache.has(k)) return cache.get(k);
  const m = new THREE.MeshStandardMaterial({ color, roughness: .42, metalness: 0, envMapIntensity: .55, ...o }); cache.set(k, m); return m;
}
