import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const _curOffset = new THREE.Vector3();
const _goalOffset = new THREE.Vector3();
const _newOffset = new THREE.Vector3();
const _curSph = new THREE.Spherical();
const _goalSph = new THREE.Spherical();

interface OrbitControlsInternals {
  _sphericalDelta?: THREE.Spherical;
  _panOffset?: THREE.Vector3;
}

/**
 * Frame-rate-independent, spherical-orbital damped camera rig.
 * Interpolates in (radius, phi, theta) around the damped target so flights across
 * opposite sides of the 3D Earth or internal topology arc smoothly at orbital
 * altitude and NEVER dive inside OrbitControls.minDistance or get trapped.
 * Immediately yields the moment the user drags, zooms, or pans.
 */
export class CameraRig {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly goalPos = new THREE.Vector3();
  private readonly goalTarget = new THREE.Vector3();
  private active = false;
  private stiffness = 4.6;
  private onArrive: (() => void) | null = null;
  public userInteracting = false;
  public lastUserInteractionMs = 0;

  private readonly handleStart = () => {
    this.cancel();
    this.userInteracting = true;
    this.lastUserInteractionMs = performance.now();
  };

  private readonly handleEnd = () => {
    this.userInteracting = false;
    this.lastUserInteractionMs = performance.now();
  };

  private readonly handleWheel = () => {
    this.cancel();
    this.lastUserInteractionMs = performance.now();
  };

  constructor(camera: THREE.PerspectiveCamera, controls: OrbitControls) {
    this.camera = camera;
    this.controls = controls;
    controls.addEventListener('start', this.handleStart);
    controls.addEventListener('end', this.handleEnd);
    controls.domElement?.addEventListener('wheel', this.handleWheel, { passive: true });
  }

  get isFlying(): boolean {
    return this.active;
  }

  private clearControlsInertia(): void {
    const internals = this.controls as unknown as OrbitControlsInternals;
    internals._sphericalDelta?.set(0, 0, 0);
    internals._panOffset?.set(0, 0, 0);
  }

  flyTo(
    position: THREE.Vector3Like,
    target: THREE.Vector3Like,
    stiffness = 4.6,
    onArrive?: () => void,
  ): void {
    this.clearControlsInertia();
    this.goalPos.set(position.x, position.y, position.z);
    this.goalTarget.set(target.x, target.y, target.z);
    this.stiffness = stiffness;
    this.active = true;
    this.onArrive = onArrive ?? null;
    this.lastUserInteractionMs = performance.now();
  }

  jumpTo(position: THREE.Vector3Like, target: THREE.Vector3Like): void {
    this.clearControlsInertia();
    this.camera.position.set(position.x, position.y, position.z);
    this.controls.target.set(target.x, target.y, target.z);
    this.active = false;
    this.onArrive = null;
    this.lastUserInteractionMs = performance.now();
  }

  cancel(): void {
    this.active = false;
    this.onArrive = null;
  }

  update(dt: number): void {
    if (!this.active) return;

    const k = 1 - Math.exp(-this.stiffness * dt);
    this.lastUserInteractionMs = performance.now();

    // 1. Smoothly damp OrbitControls look-at target
    this.controls.target.lerp(this.goalTarget, k);

    // 2. Interpolate camera offset in Spherical (radius, phi, theta) so it orbits cleanly
    _curOffset.copy(this.camera.position).sub(this.controls.target);
    _goalOffset.copy(this.goalPos).sub(this.goalTarget);

    if (_curOffset.lengthSq() < 1e-4) {
      _curOffset.set(0, 5, this.controls.minDistance || 15);
    }
    if (_goalOffset.lengthSq() < 1e-4) {
      _goalOffset.set(0, 5, this.controls.minDistance || 15);
    }

    _curSph.setFromVector3(_curOffset);
    _goalSph.setFromVector3(_goalOffset);

    // Shortest horizontal orbital arc around Y axis
    let dTheta = _goalSph.theta - _curSph.theta;
    while (dTheta > Math.PI) dTheta -= Math.PI * 2;
    while (dTheta < -Math.PI) dTheta += Math.PI * 2;

    const dRadius = _goalSph.radius - _curSph.radius;
    const dPhi = _goalSph.phi - _curSph.phi;

    _curSph.radius += dRadius * k;
    _curSph.phi += dPhi * k;
    _curSph.theta += dTheta * k;

    // Respect OrbitControls distance & polar constraints so controls.update() never fights
    _curSph.radius = Math.max(
      this.controls.minDistance,
      Math.min(this.controls.maxDistance, _curSph.radius),
    );
    _curSph.phi = Math.max(
      this.controls.minPolarAngle,
      Math.min(this.controls.maxPolarAngle, _curSph.phi),
    );
    _curSph.makeSafe();

    _newOffset.setFromSpherical(_curSph);
    this.camera.position.copy(this.controls.target).add(_newOffset);

    if (
      Math.abs(dRadius) < 0.025 &&
      Math.abs(dPhi) < 0.0025 &&
      Math.abs(dTheta) < 0.0025 &&
      this.controls.target.distanceToSquared(this.goalTarget) < 0.0009
    ) {
      this.controls.target.copy(this.goalTarget);
      this.camera.position.copy(this.goalPos);
      this.active = false;
      const cb = this.onArrive;
      this.onArrive = null;
      cb?.();
    }
  }

  dispose(): void {
    this.controls.removeEventListener('start', this.handleStart);
    this.controls.removeEventListener('end', this.handleEnd);
    this.controls.domElement?.removeEventListener('wheel', this.handleWheel);
  }
}
