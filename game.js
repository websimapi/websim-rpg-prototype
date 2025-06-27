import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { stopCreationMusic } from './audio.js';

// --- Game Variables ---
let scene, camera, renderer, controls;
let sphereMesh;
const keys = {};
let gameStarted = false; // Control game loop start

const maxRotationAngle = (5 / 9) * Math.PI; // 100 degrees
const minPolar = (60 * Math.PI) / 180;
const maxPolar = (110 * Math.PI) / 180;

// --- Multiplayer Variables ---
const room = new WebsimSocket();
const players = {}; // stores other players' sprites, indexed by clientId

const manager = new THREE.LoadingManager();
const textureLoader = new THREE.TextureLoader(manager);

// --- Loading Manager ---
manager.onStart = () => {
    const loaderElement = document.getElementById('loader');
    loaderElement.style.display = 'flex';
};

manager.onLoad = () => {
    const loaderElement = document.getElementById('loader');
    const uiOverlay = document.getElementById('ui-overlay');
    loaderElement.style.display = 'none';
    uiOverlay.style.display = 'block';
    console.log('Assets loaded, starting game.');
    if (!gameStarted) {
        gameStarted = true;
        animate(); // Start the game loop only after everything is loaded
    }
};

manager.onError = (url) => {
    console.error('There was an error loading ' + url);
};

// --- Game Loop ---
function animate() {
    if (!gameStarted) return;
    requestAnimationFrame(animate);

    // Arrow key controls
    if (controls && !document.getElementById('chat-input')?.matches(':focus')) {
        const azimuthSpeed = 0.02;
        const polarSpeed = 0.02;

        let azimuthAngle = controls.getAzimuthalAngle();
        let polarAngle = controls.getPolarAngle();

        if (keys['arrowleft'] || keys['a']) {
            azimuthAngle -= azimuthSpeed;
        }
        if (keys['arrowright'] || keys['d']) {
            azimuthAngle += azimuthSpeed;
        }
        if (keys['arrowup'] || keys['w']) {
            polarAngle -= polarSpeed;
        }
        if (keys['arrowdown'] || keys['s']) {
            polarAngle += polarSpeed;
        }

        // Clamp values
        const clampedAzimuth = Math.max(controls.minAzimuthAngle, Math.min(controls.maxAzimuthAngle, azimuthAngle));
        const clampedPolar = Math.max(controls.minPolarAngle, Math.min(controls.maxPolarAngle, polarAngle));

        const distance = camera.position.length();
        const newPosition = new THREE.Vector3();
        newPosition.setFromSphericalCoords(distance, clampedPolar, clampedAzimuth);

        camera.position.copy(newPosition);
    }

    if (controls.enableDamping) {
        controls.update();
    }
    renderer.render(scene, camera);
}

async function loadImageAndSetupSphere() {
    const loaderElement = document.getElementById('loader');
    try {
        loaderElement.querySelector('p').textContent = 'Conjuring a vision for a new realm...';
        loaderElement.style.display = 'flex';

        // Use AI to generate a creative prompt for the panoramic background
        const promptCompletion = await websim.chat.completions.create({
            messages: [{
                role: "system",
                content: `You are a creative assistant that generates vivid, concise prompts for an AI image generator. The prompt should describe a 360-degree equirectangular panoramic fantasy landscape. Focus on creating a unique and epic atmosphere. Respond with only the prompt text and nothing else.`
            }, {
                role: "user",
                content: "Generate a new fantasy landscape prompt."
            }]
        });
        const panoramicPrompt = promptCompletion.content;

        loaderElement.querySelector('p').textContent = 'Generating panoramic image, this may take a moment...';

        const imageResult = await websim.imageGen({
            prompt: panoramicPrompt,
            aspect_ratio: "2:1" // Correct parameter for 2:1 aspect ratio
        });

        if (!imageResult || !imageResult.url) {
            throw new Error("Image generation failed or returned no URL.");
        }

        loaderElement.querySelector('p').textContent = 'Loading image texture...';
        
        // Wrap texture loading in a promise to await its completion
        await new Promise((resolve, reject) => {
            textureLoader.load(
                imageResult.url,
                (texture) => { // onLoad
                    texture.mapping = THREE.EquirectangularReflectionMapping;
                    const geometry = new THREE.SphereGeometry(50, 60, 40);
                    const material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide });
                    sphereMesh = new THREE.Mesh(geometry, material);
                    scene.add(sphereMesh);
                    sphereMesh.rotation.y = (2 / 4) * Math.PI;
                    resolve();
                },
                undefined, // onProgress
                (err) => reject(err) // onError
            );
        });

    } catch (error) {
        console.error("Error in loadImageAndSetupSphere:", error);
        loaderElement.querySelector('p').textContent = 'Error generating or loading image. Please try refreshing.';
        const errPre = document.createElement('pre');
        errPre.textContent = error.message ? error.message : JSON.stringify(error, null, 2);
        loaderElement.appendChild(errPre);
        throw error; // Re-throw to be caught by initGame
    }
}

function onWindowResize() {
    if (!camera || !renderer) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// --- Initialization ---
export async function initGame(characterData) {
    stopCreationMusic();
    
    document.getElementById('character-creation-screen').style.display = 'none';
    const gameContainer = document.getElementById('game-container');
    gameContainer.style.display = 'block';

    // Scene
    scene = new THREE.Scene();

    // Camera
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 0, 0.1);

    // Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true, stencil: false });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    if(gameContainer.firstChild) {
         gameContainer.removeChild(gameContainer.firstChild);
    }
    gameContainer.insertBefore(renderer.domElement, gameContainer.firstChild);

    // OrbitControls
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.rotateSpeed = -0.3;

    controls.minAzimuthAngle = -maxRotationAngle;
    controls.maxAzimuthAngle = maxRotationAngle;

    controls.enableDamping = true;
    controls.dampingFactor = 0.05;

    controls.minPolarAngle = minPolar;
    controls.maxPolarAngle = maxPolar;

    // Load image and set up the sphere. Errors will be caught and displayed.
    try {
        await loadImageAndSetupSphere();
    } catch (e) {
        console.error("Halting game initialization due to scene setup failure.");
        return; // Stop if the background couldn't be loaded
    }

    // Event Listeners
    window.addEventListener('resize', onWindowResize, false);
    
    document.addEventListener('keydown', (event) => {
        keys[event.key.toLowerCase()] = true;
    });
    document.addEventListener('keyup', (event) => (keys[event.key.toLowerCase()] = false));

    // Animation loop is started by the LoadingManager when the texture is loaded.
}