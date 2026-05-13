'use strict';

let gl;
let surface;
let surfaceWebCam;
let sphere;                     
let shProgram;
let spaceball;
let stereoCam;

let iTextureWebCam = null;
let iTextureSolid  = null;      

let video;

window.orbitRadius = 1.3;
window.sourcePosEye = [0, 0, 0];

let sensorWS = null;
let sensorOrientation = null;   
let lastAccel = [0, 0, 0];

function buildTiltMatrixFromAccel(ax, ay, az) {
    const len = Math.hypot(ax, ay, az);
    if (len < 1e-6) return m4.identity();
    const gx = ax/len, gy = ay/len, gz = az/len;

    const vx = -gx, vy = -gy, vz = -gz;

    const dot = vy;                     
    const cx = vz, cy = 0, cz = -vx;    
    const sLen = Math.hypot(cx, cy, cz);

    if (sLen < 1e-6) {
        return dot > 0 ? m4.identity() : m4.axisRotation([1,0,0], Math.PI);
    }
    const angle = Math.atan2(sLen, dot);
    return m4.axisRotation([cx/sLen, cy/sLen, cz/sLen], angle);
}

function setSensorStatus(text, kind) {
    const el = document.getElementById('sensorStatus');
    if (!el) return;
    el.textContent = text;
    el.className = 'status ' + (kind || 'idle');
}

function connectSensor(url) {
    disconnectSensor();
    try {
        sensorWS = new WebSocket(url);
    } catch (e) {
        setSensorStatus('bad URL: ' + e.message, 'err');
        return;
    }
    setSensorStatus('connecting…', 'wait');
    sensorWS.onopen    = () => setSensorStatus('connected', 'ok');
    sensorWS.onclose   = () => setSensorStatus('disconnected', 'idle');
    sensorWS.onerror   = () => setSensorStatus('error (see console)', 'err');
    sensorWS.onmessage = (ev) => {
        try {
            const data = JSON.parse(ev.data);
            // Sensor Server APK payload: { values:[x,y,z], timestamp, accuracy }
            const v = data.values || data.data || null;
            if (v && v.length >= 3) {
                lastAccel = [v[0], v[1], v[2]];
                sensorOrientation = buildTiltMatrixFromAccel(v[0], v[1], v[2]);
                const el = document.getElementById('accelReadout');
                if (el) el.textContent =
                    `ax=${v[0].toFixed(2)}  ay=${v[1].toFixed(2)}  az=${v[2].toFixed(2)}`;
            }
        } catch (_) {}
    };
}

function disconnectSensor() {
    if (sensorWS) {
        try { sensorWS.close(); } catch(_) {}
        sensorWS = null;
    }
    sensorOrientation = null;
    const el = document.getElementById('accelReadout');
    if (el) el.textContent = '—';
}

window.connectSensor = connectSensor;
window.disconnectSensor = disconnectSensor;

function ShaderProgram(name, program) {

    this.name = name;
    this.prog = program;

    this.iAttribVertex = -1;
    this.iAttribTexCoords = -1;
    this.iColor = -1;
    this.iModelViewProjectionMatrix = -1;
    this.iModelViewMatrix = -1;
    this.iTMU0 = -1;

    this.Use = function() {
        gl.useProgram(this.prog);
    }
}

function draw() { 
    gl.clearColor(0,0,0,1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.uniform1i(shProgram.iTMU0, 0);

    // PATH ZERO: DRAW ZERO PARALLAX WEBCAM

    if (iTextureWebCam) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, iTextureWebCam);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0,0, gl.RGBA, gl.UNSIGNED_BYTE, video);
    }

    // PATH ZERO: draw the webcam billboard at zero parallax (orthographic, full color)
    if (iTextureWebCam) {
        let matrOrth = m4.orthographic(0,1,0,1, 8,20);
        gl.uniformMatrix4fv(shProgram.iProjectionMatrix, false, matrOrth);
        gl.uniformMatrix4fv(shProgram.iModelViewMatrix,  false, m4.identity());

        gl.uniform1i(shProgram.bUseTexture, 1);
        gl.colorMask(true, true, true, true);
        gl.disable(gl.DEPTH_TEST);

        surfaceWebCam.idTextureDiffuse = iTextureWebCam;
        surfaceWebCam.Draw();

        gl.enable(gl.DEPTH_TEST);
        gl.clear(gl.DEPTH_BUFFER_BIT);
    }

    // CGW: surface stays still under phone tilt — the sound source orbits instead.
    // Mouse trackball still rotates the whole scene (so the user can look around).
    let modelView = spaceball.getViewMatrix();

    let rotateToPointZero = m4.axisRotation([0.707,0.707,0], 0.7);
    let translateToPointZero = m4.translation(0,0,-10);

    // Sound source position in MODEL space: phone tilt rotates a base vector
    // [0, 0, orbitRadius] around the surface center (origin).
    const tilt = sensorOrientation || m4.identity();
    const srcModelPos  = m4.transformPoint(tilt, [0, 0, window.orbitRadius]);
    const sphereLocal  = m4.translation(srcModelPos[0], srcModelPos[1], srcModelPos[2]);

    // Eye-space (cycloptic) source position for the audio panner.
    const cycView = m4.multiply(translateToPointZero, m4.multiply(rotateToPointZero, modelView));
    window.sourcePosEye = m4.transformPoint(cycView, srcModelPos);
    if (window.Audio_CGW) {
        Audio_CGW.setSourcePosition(window.sourcePosEye[0], window.sourcePosEye[1], window.sourcePosEye[2]);
    }
    const sphereColor = new Float32Array([1.0, 0.85, 0.2, 1.0]);  // warm yellow

    const colorPolygon = new Float32Array([0.5,0.5,0.5,1]);
    const colorEdge    = new Float32Array([1,1,1,1]);

    // The FIRST PASS (for the left eye)

    let matrLeftFrustum = stereoCam.calcLeftFrustum();
    gl.uniformMatrix4fv(shProgram.iProjectionMatrix, false, matrLeftFrustum);

    let translateLeftEye = m4. translation(stereoCam.eyeSeparation/2, 0, 0);

    let matAccum0 = m4.multiply(rotateToPointZero, modelView );
    let matAccum1 = m4.multiply(translateLeftEye, matAccum0 );
    let matAccum2 = m4.multiply(translateToPointZero, matAccum1 );
        
    gl.uniformMatrix4fv(shProgram.iModelViewMatrix, false, matAccum2 );

    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1,0);

    gl.uniform1i(shProgram.bUseTexture, 0 );
    
    gl.colorMask(true, false, false, true);
    gl.uniform4fv(shProgram.iColor, colorPolygon );
    surface.Draw();
    gl.uniform4fv(shProgram.iColor, colorEdge );
    surface.DrawWireframe();

    // CGW: draw the sound-source sphere (left eye)
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.uniformMatrix4fv(shProgram.iModelViewMatrix, false, m4.multiply(matAccum2, sphereLocal));
    gl.uniform4fv(shProgram.iColor, sphereColor);
    sphere.Draw();
    gl.enable(gl.POLYGON_OFFSET_FILL);

    // The SECOND PASS (for the right eye)

    gl.clear(gl.DEPTH_BUFFER_BIT);

    let matrRightFrustum = stereoCam.calcRightFrustum();
    gl.uniformMatrix4fv(shProgram.iProjectionMatrix, false, matrRightFrustum);

    let translateRightEye = m4. translation(-stereoCam.eyeSeparation/2, 0, 0);

    matAccum0 = m4.multiply(rotateToPointZero, modelView );
    matAccum1 = m4.multiply(translateRightEye, matAccum0 );
    matAccum2 = m4.multiply(translateToPointZero, matAccum1 );

    gl.uniformMatrix4fv(shProgram.iModelViewMatrix, false, matAccum2 );

    gl.colorMask(false, true, true, true);
    gl.uniform4fv(shProgram.iColor, colorPolygon );
    surface.Draw();
    gl.uniform4fv(shProgram.iColor, colorEdge );
    surface.DrawWireframe();

    // CGW: draw the sound-source sphere (right eye)
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.uniformMatrix4fv(shProgram.iModelViewMatrix, false, m4.multiply(matAccum2, sphereLocal));
    gl.uniform4fv(shProgram.iColor, sphereColor);
    sphere.Draw();

    // RESET specific params to their default state

    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.colorMask(true, true, true, true);
}



function initGL() {
    let prog = createProgram( gl, vertexShaderSource, fragmentShaderSource );

    shProgram = new ShaderProgram('Basic', prog);
    shProgram.Use();

    shProgram.iAttribVertex              = gl.getAttribLocation(prog, "vertex");
    shProgram.iAttribTexCoords           = gl.getAttribLocation(prog, "tex");
    shProgram.iModelViewMatrix           = gl.getUniformLocation(prog, "ModelViewMatrix");
    shProgram.iProjectionMatrix          = gl.getUniformLocation(prog, "ProjectionMatrix");
    shProgram.iColor                     = gl.getUniformLocation(prog, "color");
    shProgram.bUseTexture                = gl.getUniformLocation(prog, "bUseTexture");
   
    shProgram.iTMU0                      = gl.getUniformLocation(prog, "iTMU0");

    let data = {};
    
    CreateSurfaceData(data)

    surface = new Model('Surface');
    surface.BufferData(data.verticesF32, data.indicesU16, data.texcoordsF32);

    surfaceWebCam = new Model('SurfaceWebCam');
    let webCamData = {};
    CreateWebCamSurfaceData(webCamData);
    surfaceWebCam.BufferData(webCamData.verticesF32, webCamData.indicesU16, webCamData.texcoordsF32);

    // CGW: sound source visualization
    sphere = new Model('Sphere');
    let sphereData = {};
    CreateSphereData(sphereData, 0.40, 14, 20);
    sphere.BufferData(sphereData.verticesF32, sphereData.indicesU16, sphereData.texcoordsF32);
    sphere.idTextureDiffuse = LoadTexture();   // dummy white texture, ignored when bUseTexture=0

    stereoCam = new StereoCamera(
        .7,     // decimeters
        14.0,   // decimeters
        1.0,    // aspect ratio of canvas (square 600x600)
        0.4,    // radians
        8.0,    // decimeters
        20.0    // decimeters
    );
    window.stereoCam = stereoCam;

    surface.idTextureDiffuse  = LoadTexture();

    gl.enable(gl.DEPTH_TEST);
}

function createProgram(gl, vShader, fShader) {
    let vsh = gl.createShader( gl.VERTEX_SHADER );
    gl.shaderSource(vsh,vShader);
    gl.compileShader(vsh);
    if ( ! gl.getShaderParameter(vsh, gl.COMPILE_STATUS) ) {
        throw new Error("Error in vertex shader:  " + gl.getShaderInfoLog(vsh));
     }
    let fsh = gl.createShader( gl.FRAGMENT_SHADER );
    gl.shaderSource(fsh, fShader);
    gl.compileShader(fsh);
    if ( ! gl.getShaderParameter(fsh, gl.COMPILE_STATUS) ) {
       throw new Error("Error in fragment shader:  " + gl.getShaderInfoLog(fsh));
    }
    let prog = gl.createProgram();
    gl.attachShader(prog,vsh);
    gl.attachShader(prog, fsh);
    gl.linkProgram(prog);
    if ( ! gl.getProgramParameter( prog, gl.LINK_STATUS) ) {
       throw new Error("Link error in program:  " + gl.getProgramInfoLog(prog));
    }
    return prog;
}

function init() {
    let canvas;
    try {
        canvas = document.getElementById("webglcanvas");
        gl = canvas.getContext("webgl");
        if ( ! gl ) {
            throw "Browser does not support WebGL";
        }
    }
    catch (e) {
        document.getElementById("canvas-holder").innerHTML =
            "<p>Sorry, could not get a WebGL graphics context.</p>";
        return;
    }
    try {
        initGL();  // initialize the WebGL graphics context
    }
    catch (e) {
        document.getElementById("canvas-holder").innerHTML =
            "<p>Sorry, could not initialize the WebGL graphics context: " + e + "</p>";
        return;
    }

    video = document.createElement('video');
    video.autoplay = true;

    // Connect to video stream
    let constraints = {video: true};
    navigator.mediaDevices.getUserMedia(constraints).then(function (stream) {
        video.srcObject = stream;

        let track = stream.getVideoTracks()[0];
        let settings = track.getSettings();

        video.oncanplay = function () {
            console.log("Video object is ready to render frames");
            iTextureWebCam = CreateWebCamTexture(settings.width, settings.height);
        };

        // Fired when the browser has metadata (width, height, duration, etc.)
        video.onloadedmetadata = function () {
            console.log("Video object metadata is loaded:", video.videoWidth, video.videoHeight);
            video.play();
        };
    })
    .catch(function(err) {
        console.log(err.name + ": " + err.message);
    }
    );

    setInterval(draw, 1/20);

    spaceball = new TrackballRotator(canvas, draw, 0);

    draw();
}
