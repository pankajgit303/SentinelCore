import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/**
 * Frame-rate-independent, exponentially damped camera rig.
 * Any programmatic flight immediately yields the moment the user drags, zooms or pans.
 */
export class CameraRig {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly goalPos = new THREE.Vector3();
  private readonly goalTarget = new THREE.Vector3();
  private active = false;
  private stiffness = 3.2;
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

  flyTo(position: THREE.Vector3Like, target: THREE.Vector3Like, stiffness = 3.2, onArrive?: () => void): void {
    this.goalPos.set(position.x, position.y, position.z);
    this.goalTarget.set(target.x, target.y, target.z);
    this.stiffness = stiffness;
    this.active = true;
    this.onArrive = onArrive ?? null;
  }

  jumpTo(position: THREE.Vector3Like, target: THREE.Vector3Like): void {
    this.camera.position.set(position.x, position.y, position.z);
    this.controls.target.set(target.x, target.y, target.z);
    this.active = false;
    this.onArrive = null;
  }

  cancel(): void {
    this.active = false;
    this.onArrive = null;
  }

  update(dt: number): void {
    if (!this.active) return;
    const k = 1 - Math.exp(-this.stiffness * dt);
    this.camera.position.lerp(this.goalPos, k);
    this.controls.target.lerp(this.goalTarget, k);
    if (
      this.camera.position.distanceToSquared(this.goalPos) < 0.0009 &&
      this.controls.target.distanceToSquared(this.goalTarget) < 0.0009
    ) {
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
