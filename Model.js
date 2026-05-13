

function deg2rad(angle) {
    return angle * Math.PI / 180;
}

// p: an array of xyz vertex coords
// t: an array of uv tex coords
function Vertex(p,t)
{
    this.p = p;
    this.t = t;
    this.normal = [];
    this.triangles = [];
}

function Triangle(v0, v1, v2)
{
    this.v0 = v0;
    this.v1 = v1;
    this.v2 = v2;
    this.normal = [];
    this.tangent = [];
}

// Model Constructor function
function Model(name) {
    this.name = name;
    this.iVertexBuffer = gl.createBuffer();
    this.iTexCoordsBuffer = gl.createBuffer();
    this.iIndexBuffer = gl.createBuffer();
    this.count = 0;

    // Identifier of a diffuse texture
    this.idTextureDiffuse  = -1;

    this.BufferData = function(vertices, indices, texCoords) {

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iVertexBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iTexCoordsBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, texCoords, gl.STATIC_DRAW);

        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.iIndexBuffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

        this.count = indices.length;
    }

    this.Draw = function() {
        
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.idTextureDiffuse);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iVertexBuffer);
        gl.vertexAttribPointer(shProgram.iAttribVertex, 3, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(shProgram.iAttribVertex);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.iTexCoordsBuffer);
        gl.vertexAttribPointer(shProgram.iAttribTexCoords, 2, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(shProgram.iAttribTexCoords);

        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.iIndexBuffer);

        //gl.drawArrays(gl.LINE_STRIP, 0, this.count);
        gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0);
    }

    this.DrawWireframe = function() {

        for (let p=0; p<this.count; p+=3)                   
            gl.drawElements(gl.LINE_LOOP, 3, gl.UNSIGNED_SHORT, p*2);
    }
}

function CreateSurfaceData(data)
{
    const rMin   = (typeof window !== 'undefined' && window.rMin)   ? window.rMin   : 0.5;
    const rMax   = (typeof window !== 'undefined' && window.rMax)   ? window.rMax   : 1.0;
    const dr     = (typeof window !== 'undefined' && window.dr)     ? window.dr     : 0.05;
    const dTheta = (typeof window !== 'undefined' && window.dTheta) ? window.dTheta : Math.PI / 36;

    const numR     = Math.max(2, Math.floor((rMax - rMin) / dr) + 1);
    const numTheta = Math.max(3, Math.floor((2 * Math.PI) / dTheta) + 1);

    let vertices = [];
    for (let i = 0; i < numR; i++) {
        const r = rMin + i * dr;
        for (let j = 0; j < numTheta; j++) {
            const theta = (j === numTheta - 1) ? 2 * Math.PI : j * dTheta;
            const x = -Math.cos(theta) / (2 * r) - (r*r*r * Math.cos(3 * theta)) / 6;
            const y =  Math.sin(theta) / (2 * r) + (r*r*r * Math.sin(3 * theta)) / 6;
            const z =  r * Math.cos(theta);
            const u = (r - rMin) / (rMax - rMin);
            const v = theta / (2 * Math.PI);
            vertices.push(new Vertex([x, y, z], [u, v]));
        }
    }

    let triangles = [];
    for (let i = 0; i < numR - 1; i++) {
        for (let j = 0; j < numTheta - 1; j++) {
            const v0 = i * numTheta + j;
            const v1 = i * numTheta + j + 1;
            const v2 = (i + 1) * numTheta + j;
            const v3 = (i + 1) * numTheta + j + 1;
            triangles.push(new Triangle(v0, v2, v1));
            triangles.push(new Triangle(v1, v2, v3));
        }
    }

    data.verticesF32  = new Float32Array(vertices.length * 3);
    data.texcoordsF32 = new Float32Array(vertices.length * 2);
    for (let i = 0, len = vertices.length; i < len; i++) {
        data.verticesF32[i*3 + 0] = vertices[i].p[0];
        data.verticesF32[i*3 + 1] = vertices[i].p[1];
        data.verticesF32[i*3 + 2] = vertices[i].p[2];
        data.texcoordsF32[i*2 + 0] = vertices[i].t[0];
        data.texcoordsF32[i*2 + 1] = vertices[i].t[1];
    }

    data.indicesU16 = new Uint16Array(triangles.length * 3);
    for (let i = 0, len = triangles.length; i < len; i++) {
        data.indicesU16[i*3 + 0] = triangles[i].v0;
        data.indicesU16[i*3 + 1] = triangles[i].v1;
        data.indicesU16[i*3 + 2] = triangles[i].v2;
    }
}

// Small UV-sphere used to visualize the sound source position.
// Center at origin, radius `radius`, lat/lon segments `nLat`/`nLon`.
function CreateSphereData(data, radius, nLat, nLon) {
    radius = radius || 0.08;
    nLat = nLat || 12;
    nLon = nLon || 16;

    const verts = [];
    const tex   = [];
    for (let i = 0; i <= nLat; i++) {
        const phi = Math.PI * (i / nLat) - Math.PI / 2;   // -pi/2 .. pi/2
        const cp = Math.cos(phi), sp = Math.sin(phi);
        for (let j = 0; j <= nLon; j++) {
            const lam = 2 * Math.PI * (j / nLon);
            const cl = Math.cos(lam), sl = Math.sin(lam);
            verts.push(radius * cp * cl, radius * sp, radius * cp * sl);
            tex.push(j / nLon, i / nLat);
        }
    }
    const idx = [];
    const stride = nLon + 1;
    for (let i = 0; i < nLat; i++) {
        for (let j = 0; j < nLon; j++) {
            const a = i * stride + j;
            const b = a + 1;
            const c = a + stride;
            const d = c + 1;
            idx.push(a, c, b, b, c, d);
        }
    }
    data.verticesF32  = new Float32Array(verts);
    data.texcoordsF32 = new Float32Array(tex);
    data.indicesU16   = new Uint16Array(idx);
}

function CreateWebCamSurfaceData(data)
{
    data.verticesF32 = new Float32Array([
        0.0, 0.0, -10.0,
        1.0, 0.0, -10.0,
        1.0, 1.0, -10.0,
        0.0, 1.0, -10.0,
    ]);
    data.texcoordsF32 = new Float32Array([
        0.0, 1.0,
        1.0, 1.0,
        1.0, 0.0,
        0.0, 0.0,
    ]);
    data.indicesU16 = new Uint16Array([0, 1, 2, 0, 2, 3]);
}