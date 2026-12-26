// One conservative frustum for small street furniture. Include off-screen
// casters that can still project into the view. This lets a batch use the
// same compact instance list for the shadow and main passes.
import { Frustum, Matrix4, Sphere, Vector3 } from 'three';

export class StreetVisibility {
  constructor() {
    this.volume = new Frustum();
    this.matrix = new Matrix4();
    this.downhill = new Vector3();
    this.bound = new Sphere();
    this.ready = false;
  }
  prepare(camera, sun, shadows) {
    camera.updateMatrixWorld();
    this.volume.setFromProjectionMatrix(
      this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    this.downhill.copy(sun).multiplyScalar(shadows ? -Math.min(6, 1 / Math.max(0.01, sun.y)) : 0);
    this.ready = true;
  }
  visible(point, radius, height = 0) {
    if (!this.ready) return true;
    const ball = this.bound;
    ball.center.copy(point);
    ball.radius = radius;
    if (this.volume.intersectsSphere(ball)) return true;
    if (!height || !this.downhill.y) return false;
    ball.center.addScaledVector(this.downhill, height * 0.5);
    ball.radius += this.downhill.length() * height * 0.5;
    return this.volume.intersectsSphere(ball);
  }
}
