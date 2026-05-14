'use strict';

const scene  = new THREE.Scene();
const camera = new THREE.Camera();  // AR.js will drive its projectionMatrix
scene.add(camera);

const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha:     true
});
renderer.setClearColor(new THREE.Color('lightgrey'), 0);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.domElement.style.position = 'absolute';
renderer.domElement.style.top      = '0px';
renderer.domElement.style.left     = '0px';
document.body.appendChild(renderer.domElement);

scene.add(new THREE.AmbientLight(0xffffff, 0.6));
const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
dirLight.position.set(1, 2, 3);
scene.add(dirLight);

const arToolkitSource = new THREEx.ArToolkitSource({
    sourceType: 'webcam',
});
arToolkitSource.init(() => {
    setTimeout(() => onResize(), 200);
    // hide the loader once the camera is live
    const loader = document.querySelector('.arjs-loader');
    if (loader) loader.style.display = 'none';
});

function onResize() {
    arToolkitSource.onResizeElement();
    arToolkitSource.copyElementSizeTo(renderer.domElement);
    if (arToolkitContext.arController !== null) {
        arToolkitSource.copyElementSizeTo(arToolkitContext.arController.canvas);
    }
}
window.addEventListener('resize', onResize);

const arToolkitContext = new THREEx.ArToolkitContext({
    // Use the standard AR.js camera calibration that ships with the library
    cameraParametersUrl:
        'https://raw.githack.com/AR-js-org/AR.js/master/data/data/camera_para.dat',
    detectionMode: 'mono',
});
arToolkitContext.init(() => {
    camera.projectionMatrix.copy(arToolkitContext.getProjectionMatrix());
});

// A three.js Object3D that gets matched to the detected marker
const markerRoot = new THREE.Group();
scene.add(markerRoot);

new THREEx.ArMarkerControls(arToolkitContext, markerRoot, {
    type:        'pattern',
    patternUrl:  './marker/pattern-marker.patt',
    // To test before generating your own marker, you can temporarily switch to:
    // type: 'pattern',
    // patternUrl: 'https://raw.githack.com/AR-js-org/AR.js/master/data/data/patt.hiro',
});

const surfaceGeom = buildSurfaceGeometry({ rMin: 0.5, rMax: 1.0 });

// Two-material look: gold fill + bright wireframe overlay
const fillMat = new THREE.MeshStandardMaterial({
    color: 0xffaa33,
    metalness: 0.4,
    roughness: 0.5,
    side: THREE.DoubleSide,
});
const wireMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    wireframe: true,
    transparent: true,
    opacity: 0.35,
});

const surfaceMesh = new THREE.Mesh(surfaceGeom, fillMat);
const wireMesh    = new THREE.Mesh(surfaceGeom, wireMat);

// Scale: marker frame in AR.js is roughly 1 unit. The raw surface spans
// roughly +-2 units, so shrink it. Lift it slightly so it does not Z-fight
// with the marker plane.
const surfaceGroup = new THREE.Group();
surfaceGroup.scale.setScalar(0.35);
surfaceGroup.position.y = 0.4;
surfaceGroup.add(surfaceMesh);
surfaceGroup.add(wireMesh);
markerRoot.add(surfaceGroup);

// Gentle idle rotation so the user immediately sees that it is a 3D object
let lastTime = performance.now();
function tick() {
    requestAnimationFrame(tick);
    const t = performance.now();
    const dt = (t - lastTime) / 1000;
    lastTime = t;

    surfaceGroup.rotation.y += dt * 0.6;

    if (arToolkitSource.ready) {
        arToolkitContext.update(arToolkitSource.domElement);
        // Hide everything until the marker is found, otherwise the surface
        // hangs in space at the world origin.
        scene.visible = camera.visible;
    }
    renderer.render(scene, camera);
}
tick();
