import * as THREE from 'three';
import { stopCreationMusic } from './audio.js';

// --- Game Variables ---
let scene, camera, renderer;
let player, playerVelocity = new THREE.Vector3();
const playerSpeed = 10.0;
const playerSize = 2;
let keys = {};
let gameStarted = false;

let lastHorizontalDirection = 'left'; // 'left' or 'right'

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
    gameStarted = true;
    animate(); // Start the game loop only after everything is loaded
};

manager.onError = (url) => {
    console.error('There was an error loading ' + url);
};

// --- Game Loop ---
function animate() {
    if (!gameStarted) return;
    requestAnimationFrame(animate);
    const deltaTime = 0.016; // a simplified delta time
    updatePlayer(deltaTime);
    renderer.render(scene, camera);
}

// --- Player & Camera Movement ---
function updatePlayer(deltaTime) {
    playerVelocity.set(0, 0, 0);

    let movedHorizontally = false;
    if (keys['w']) playerVelocity.z -= 1;
    if (keys['s']) playerVelocity.z += 1;
    if (keys['a']) {
        playerVelocity.x -= 1;
        lastHorizontalDirection = 'left';
        movedHorizontally = true;
    }
    if (keys['d']) {
        playerVelocity.x += 1;
        lastHorizontalDirection = 'right';
        movedHorizontally = true;
    }

    if (movedHorizontally) {
        if (lastHorizontalDirection === 'right') {
            player.scale.x = -playerSize;
        } else {
            player.scale.x = playerSize;
        }
    }

    if (playerVelocity.length() > 0) {
        playerVelocity.normalize().multiplyScalar(playerSpeed * deltaTime);
        player.position.add(playerVelocity);
    }
    
    // Update camera to follow player
    camera.position.x = player.position.x;
    camera.position.z = player.position.z + 10;
    camera.position.y = player.position.y + 15;
    camera.lookAt(player.position);
}

// --- Window Resize ---
function onWindowResize() {
    if (!camera || !renderer) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// --- Initialization ---
export function initGame(playerSpriteUrl) {
    stopCreationMusic();
    
    document.getElementById('character-creation-screen').style.display = 'none';
    document.getElementById('game-container').style.display = 'block';

    // Scene
    scene = new THREE.Scene();

    // Camera
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 15, 10);
    camera.lookAt(0, 0, 0);

    // Renderer
    const gameContainer = document.getElementById('game-container');
    renderer = new THREE.WebGLRenderer({ antialias: true, stencil: false });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    gameContainer.insertBefore(renderer.domElement, gameContainer.firstChild);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
    directionalLight.position.set(10, 20, 5);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 1024;
    directionalLight.shadow.mapSize.height = 1024;
    scene.add(directionalLight);

    // Skybox
    const bgTexture = textureLoader.load('background.png', () => {
        const rt = new THREE.WebGLCubeRenderTarget(bgTexture.image.height);
        rt.fromEquirectangularTexture(renderer, bgTexture);
        scene.background = rt.texture;
    });

    // Ground
    const groundTexture = textureLoader.load('ground-texture.png');
    groundTexture.wrapS = THREE.RepeatWrapping;
    groundTexture.wrapT = THREE.RepeatWrapping;
    groundTexture.repeat.set(50, 50);
    const groundMaterial = new THREE.MeshStandardMaterial({ map: groundTexture });
    const groundGeometry = new THREE.PlaneGeometry(200, 200);
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Player
    const playerTexture = textureLoader.load(playerSpriteUrl);
    const playerMaterial = new THREE.SpriteMaterial({ map: playerTexture });
    player = new THREE.Sprite(playerMaterial);
    player.scale.set(playerSize, playerSize, playerSize);
    player.position.y = playerSize / 2; // Position sprite slightly above the ground
    scene.add(player);

    // Event Listeners
    window.addEventListener('resize', onWindowResize, false);
    document.addEventListener('keydown', (event) => (keys[event.key.toLowerCase()] = true));
    document.addEventListener('keyup', (event) => (keys[event.key.toLowerCase()] = false));
}