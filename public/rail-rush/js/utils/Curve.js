import * as THREE from 'three';

/**
 * "Curved world": every vertex is pushed down (and slightly sideways) by the square of its
 * distance ahead of the camera. The ground seems to fall away over a horizon, new objects
 * rise up from behind it (hiding pop-in), and a slow sideways drift makes the track feel alive.
 *
 *   d      = max(0, camera.z - world.z - START)   (distance ahead, after a short flat zone)
 *   y'     = y - CURVE.y * d^2
 *   x'     = x + CURVE.x * d^2
 *
 * The uniform is shared by all patched materials, so changing CURVE.value bends the whole world.
 */
export const CURVE = { value: new THREE.Vector2(0, 0.0007) };
export const CURVE_START = 6.0;

/** GLSL that replaces three.js' <project_vertex> chunk (handles instancing). */
export const CURVE_VERTEX = /* glsl */`
    vec4 cwp = vec4( transformed, 1.0 );
    #ifdef USE_INSTANCING
        cwp = instanceMatrix * cwp;
    #endif
    cwp = modelMatrix * cwp;
    float cd = max( 0.0, cameraPosition.z - cwp.z - ${CURVE_START.toFixed(1)} );
    cwp.y -= uCurve.y * cd * cd;
    cwp.x += uCurve.x * cd * cd;
    vec4 mvPosition = viewMatrix * cwp;
    gl_Position = projectionMatrix * mvPosition;
`;

/** Patch a built-in material (Standard, Lambert, Basic...) so it follows the curve. Returns the material. */
export function curved(mat) {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, r) => {
        prev?.(shader, r);
        shader.uniforms.uCurve = CURVE;
        shader.vertexShader = 'uniform vec2 uCurve;\n' + shader.vertexShader.replace('#include <project_vertex>', CURVE_VERTEX);
    };
    mat.customProgramCacheKey = () => 'curved-' + mat.type;
    return mat;
}

/** Same displacement on the CPU, for things placed manually (camera targets, light probes). */
export function curveOffset(z, camZ) {
    const d = Math.max(0, camZ - z - CURVE_START);
    return { x: CURVE.value.x * d * d, y: -CURVE.value.y * d * d };
}
