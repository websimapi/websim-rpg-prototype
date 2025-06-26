import * as THREE from 'three';
import { stopCreationMusic } from './audio.js';

// --- Game Variables ---
let scene, camera, renderer;
let player, playerVelocity = new THREE.Vector3();
const playerSpeed = 10.0;
const playerSize = 2;
let keys = {};
let gameStarted = false;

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
    const previousPosition = player.position.clone();
    playerVelocity.set(0, 0, 0);

    if (keys['w']) playerVelocity.z -= 1;
    if (keys['s']) playerVelocity.z += 1;
    if (keys['a']) playerVelocity.x -= 1;
    if (keys['d']) playerVelocity.x += 1;

    if (playerVelocity.length() > 0) {
        playerVelocity.normalize().multiplyScalar(playerSpeed * deltaTime);
        player.position.add(playerVelocity);
    }
    
    // Update camera to follow player
    camera.position.x = player.position.x;
    camera.position.z = player.position.z + 10;
    camera.position.y = player.position.y + 15;
    camera.lookAt(player.position);

    // Send presence update if position changed
    if (!player.position.equals(previousPosition)) {
        room.updatePresence({
            x: player.position.x,
            y: player.position.y,
            z: player.position.z
        });
    }
}

// --- Window Resize ---
function onWindowResize() {
    if (!camera || !renderer) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// --- Multiplayer Logic ---
function handlePresenceUpdate() {
    // Note: room.presence is already updated by the time this callback is fired.
    const currentPresence = room.presence;
    const myId = room.clientId;

    // Add or update other players based on presence data
    for (const clientId in currentPresence) {
        if (clientId === myId) continue;

        const playerData = currentPresence[clientId];
        // Ensure player data is complete before rendering
        if (!playerData.spriteUrl || playerData.x === undefined) {
            continue;
        }

        if (players[clientId]) {
            // Player exists, update their position
            players[clientId].sprite.position.set(playerData.x, playerData.y, playerData.z);
        } else {
            // New player has joined
            console.log(`Player ${clientId} joining`);
            const playerTexture = textureLoader.load(playerData.spriteUrl);
            const playerMaterial = new THREE.SpriteMaterial({ map: playerTexture, transparent: true });
            const newPlayerSprite = new THREE.Sprite(playerMaterial);
            newPlayerSprite.scale.set(playerSize, playerSize, playerSize);
            newPlayerSprite.position.set(playerData.x, playerData.y, playerData.z);
            scene.add(newPlayerSprite);
            players[clientId] = { sprite: newPlayerSprite };
        }
    }

    // Remove players who have left
    for (const clientId in players) {
        if (!currentPresence[clientId]) {
            console.log(`Player ${clientId} leaving`);
            // Clean up Three.js objects to free memory
            if (players[clientId].sprite.material.map) {
                players[clientId].sprite.material.map.dispose();
            }
            players[clientId].sprite.material.dispose();
            scene.remove(players[clientId].sprite);
            delete players[clientId];
        }
    }
}

// --- Initialization ---
export async function initGame(characterData) {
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
    const playerTexture = textureLoader.load(characterData.imageUrl);
    const playerMaterial = new THREE.SpriteMaterial({ map: playerTexture, transparent: true });
    player = new THREE.Sprite(playerMaterial);
    player.scale.set(playerSize, playerSize, playerSize);
    player.position.y = playerSize / 2; // Position sprite slightly above the ground
    scene.add(player);

    // Initialize multiplayer connection
    await room.initialize();

    // Set initial presence for this client
    room.updatePresence({
        x: player.position.x,
        y: player.position.y,
        z: player.position.z,
        spriteUrl: characterData.imageUrl,
        name: characterData.name
    });

    // Subscribe to presence changes
    room.subscribePresence(handlePresenceUpdate);

    // Immediately process any players already in the room
    handlePresenceUpdate();

    // Event Listeners
    window.addEventListener('resize', onWindowResize, false);
    document.addEventListener('keydown', (event) => (keys[event.key.toLowerCase()] = true));
    document.addEventListener('keyup', (event) => (keys[event.key.toLowerCase()] = false));
}