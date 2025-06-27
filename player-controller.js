import * as THREE from 'three';

const room = new WebsimSocket();

// --- Player & Camera Control Variables ---
let player, camera, ground;
let playerVelocity = new THREE.Vector3();
const playerSpeed = 10.0;
const playerSize = 2;

// Input state
let keys = {};
let chatInputActive = false;
let targetPosition = null;

// Camera state
let cameraAzimuthAngle = 0; // Left/right rotation
let cameraPitchAngle = Math.atan2(15, 10); // Up/down tilt
let cameraDistance = Math.sqrt(15 * 15 + 10 * 10); // ~18
const cameraRotationSpeed = 1.5; // radians per second
const cameraPitchSpeed = 1.0; // radians per second
const minPitchAngle = 0.4;
const maxPitchAngle = Math.PI / 2 - 0.2;
const minZoomDistance = 5;
const maxZoomDistance = 40;

// Click-to-move
let raycaster = new THREE.Raycaster();
let mouse = new THREE.Vector2();

function onMouseClick(event) {
    if (chatInputActive) return;

    // Prevent click-to-move if the click is inside the chat UI.
    const chatWrapper = document.getElementById('chat-wrapper');
    if (chatWrapper && chatWrapper.contains(event.target)) {
        return;
    }

    // Also check the specific toggle button, as it might be outside the main window flow when collapsed
    const chatToggleButton = document.getElementById('chat-toggle-button');
    if (chatToggleButton && chatToggleButton.contains(event.target)) {
        return;
    }

    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObject(ground);

    if (intersects.length > 0) {
        targetPosition = intersects[0].point;
        const mapSize = 200;
        const border = 10;
        const limit = (mapSize / 2) - border;
        targetPosition.x = Math.max(-limit, Math.min(limit, targetPosition.x));
        targetPosition.z = Math.max(-limit, Math.min(limit, targetPosition.z));
        targetPosition.y = player.position.y;
    }
}

function onMouseWheel(event) {
    event.preventDefault();
    if (chatInputActive) return;

    // Prevent camera zoom if the mouse wheel is used over the chat UI.
    const chatWrapper = document.getElementById('chat-wrapper');
    if (chatWrapper && chatWrapper.contains(event.target)) {
        return;
    }
    
    cameraDistance += event.deltaY * 0.05;
    cameraDistance = Math.max(minZoomDistance, Math.min(maxZoomDistance, cameraDistance));
}

export function updatePlayer(deltaTime) {
    const previousPosition = player.position.clone();

    // --- Handle Keyboard Input for Movement ---
    const isMovingWithKeys = !chatInputActive && (keys['w'] || keys['s'] || keys['a'] || keys['d']);
    if (isMovingWithKeys) {
        targetPosition = null; // Cancel click-to-move
        playerVelocity.set(0, 0, 0);
        if (keys['w']) playerVelocity.z -= 1;
        if (keys['s']) playerVelocity.z += 1;
        if (keys['a']) playerVelocity.x -= 1;
        if (keys['d']) playerVelocity.x += 1;

        if (playerVelocity.lengthSq() > 0) {
            playerVelocity.applyAxisAngle(new THREE.Vector3(0, 1, 0), cameraAzimuthAngle);
            playerVelocity.normalize().multiplyScalar(playerSpeed * deltaTime);
            player.position.add(playerVelocity);
        }
    }
    // --- Handle Click-to-Move ---
    else if (targetPosition) {
        const direction = targetPosition.clone().sub(player.position);
        if (direction.length() < 0.1) {
            targetPosition = null;
        } else {
            const moveStep = playerSpeed * deltaTime;
            player.position.add(direction.normalize().multiplyScalar(Math.min(moveStep, direction.length())));
        }
    }

    // --- Clamp player position to map bounds ---
    const mapSize = 200;
    const border = 10;
    const limit = (mapSize / 2) - border;
    player.position.x = Math.max(-limit, Math.min(limit, player.position.x));
    player.position.z = Math.max(-limit, Math.min(limit, player.position.z));

    // --- Update Camera ---
    if (!chatInputActive) {
        if (keys['arrowleft']) cameraAzimuthAngle += cameraRotationSpeed * deltaTime;
        if (keys['arrowright']) cameraAzimuthAngle -= cameraRotationSpeed * deltaTime;
        if (keys['arrowup']) cameraPitchAngle += cameraPitchSpeed * deltaTime;
        if (keys['arrowdown']) cameraPitchAngle -= cameraPitchSpeed * deltaTime;
        cameraPitchAngle = Math.max(minPitchAngle, Math.min(maxPitchAngle, cameraPitchAngle));
    }

    const cameraOffset = new THREE.Vector3(
        cameraDistance * Math.cos(cameraPitchAngle),
        cameraDistance * Math.sin(cameraPitchAngle),
        0
    );
    const finalOffset = new THREE.Vector3(0, cameraOffset.y, cameraOffset.x);
    finalOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), cameraAzimuthAngle);

    camera.position.copy(player.position).add(finalOffset);
    camera.lookAt(player.position);

    // --- Send presence update if moved ---
    if (!player.position.equals(previousPosition)) {
        room.updatePresence({
            x: player.position.x,
            y: player.position.y,
            z: player.position.z
        });
    }
}

export function createPlayerController(characterData, initialCamera, gameGround) {
    camera = initialCamera;
    ground = gameGround;

    const textureLoader = new THREE.TextureLoader();
    const playerTexture = textureLoader.load(characterData.imageUrl);
    const playerMaterial = new THREE.SpriteMaterial({ map: playerTexture, transparent: true });
    player = new THREE.Sprite(playerMaterial);
    player.isPlayer = true; // Identify this as the local player's sprite
    player.scale.set(playerSize, playerSize, playerSize);
    player.position.y = playerSize / 2;

    const gameContainer = document.getElementById('game-container');
    gameContainer.addEventListener('click', onMouseClick, false);
    gameContainer.addEventListener('wheel', onMouseWheel, { passive: false });

    document.addEventListener('keydown', (event) => {
        if (chatInputActive && event.key === 'Escape') {
            document.getElementById('chat-input').blur();
        }
        keys[event.key.toLowerCase()] = true;
    });
    document.addEventListener('keyup', (event) => (keys[event.key.toLowerCase()] = false));

    return {
        player,
        setChatFocus: (isFocused) => {
            chatInputActive = isFocused;
            targetPosition = null; // Cancel movement when chat is focused
            keys = {}; // Clear key state
        }
    };
}