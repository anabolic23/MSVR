
function buildSurfaceGeometry(opts) {
    opts       = opts        || {};
    const rMin = opts.rMin   || 0.5;
    const rMax = opts.rMax   || 1.0;
    const dr   = opts.dr     || 0.05;
    const dThe = opts.dTheta || Math.PI / 36;

    const numR     = Math.max(2, Math.floor((rMax - rMin) / dr) + 1);
    const numTheta = Math.max(3, Math.floor((2 * Math.PI) / dThe) + 1);

    const positions = [];
    const uvs       = [];

    for (let i = 0; i < numR; i++) {
        const r = rMin + i * dr;
        for (let j = 0; j < numTheta; j++) {
            const theta = (j === numTheta - 1) ? 2 * Math.PI : j * dThe;
            const x = -Math.cos(theta) / (2 * r) - (r*r*r * Math.cos(3 * theta)) / 6;
            const y =  Math.sin(theta) / (2 * r) + (r*r*r * Math.sin(3 * theta)) / 6;
            const z =  r * Math.cos(theta);
            positions.push(x, y, z);
            uvs.push((r - rMin) / (rMax - rMin), theta / (2 * Math.PI));
        }
    }

    const indices = [];
    for (let i = 0; i < numR - 1; i++) {
        for (let j = 0; j < numTheta - 1; j++) {
            const a = i * numTheta + j;
            const b = a + 1;
            const c = a + numTheta;
            const d = c + 1;
            indices.push(a, c, b);
            indices.push(b, c, d);
        }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv',       new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    // Recentre around marker origin and scale to a reasonable size relative to the marker.
    geom.computeBoundingBox();
    const bb = geom.boundingBox;
    const cx = (bb.min.x + bb.max.x) / 2;
    const cy = (bb.min.y + bb.max.y) / 2;
    const cz = (bb.min.z + bb.max.z) / 2;
    geom.translate(-cx, -cy, -cz);

    return geom;
}
