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

// Touch state
let joystickActive = false;
let joystickVector = new THREE.Vector2();
let cameraTouchIdentifier = null;
let initialPinchDistance = 0;
let isTouchDevice = false;

function onMouseClick(event) {
    if (chatInputActive || isTouchDevice) return; // Disable click-to-move on touch devices

    // Prevent click-to-move if the click is inside the chat UI.
    const chatWrapper = document.getElementById('chat-wrapper');
    if (chatWrapper && chatWrapper.contains(event.target)) {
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

// --- Touch Handlers ---
function onTouchStart(event) {
    event.preventDefault();
    const joystickContainer = document.getElementById('joystick-container');

    for (const touch of event.changedTouches) {
        // Handle Joystick Touch
        if (joystickContainer.contains(touch.target)) {
            joystickActive = true;
            updateJoystick(touch);
            continue;
        }

        // Handle Camera Touch (only if not already controlling camera)
        if (cameraTouchIdentifier === null) {
            cameraTouchIdentifier = touch.identifier;
        }
    }

    // Handle Pinch-to-Zoom
    if (event.touches.length === 2) {
        const dx = event.touches[0].clientX - event.touches[1].clientX;
        const dy = event.touches[0].clientY - event.touches[1].clientY;
        initialPinchDistance = Math.sqrt(dx * dx + dy * dy);
    }
}

function onTouchMove(event) {
    event.preventDefault();
    
    for (const touch of event.changedTouches) {
        // Handle Joystick
        if (joystickActive && joystickContainer.contains(touch.target)) {
            updateJoystick(touch);
        }

        // Handle Camera
        if (touch.identifier === cameraTouchIdentifier) {
            cameraAzimuthAngle -= touch.movementX * 0.005;
            cameraPitchAngle -= touch.movementY * 0.005;
            cameraPitchAngle = Math.max(minPitchAngle, Math.min(maxPitchAngle, cameraPitchAngle));
        }
    }

    // Handle Pinch-to-Zoom
    if (event.touches.length === 2) {
        const dx = event.touches[0].clientX - event.touches[1].clientX;
        const dy = event.touches[0].clientY - event.touches[1].clientY;
        const currentPinchDistance = Math.sqrt(dx * dx + dy * dy);
        const deltaDistance = initialPinchDistance - currentPinchDistance;

        cameraDistance += deltaDistance * 0.1;
        cameraDistance = Math.max(minZoomDistance, Math.min(maxZoomDistance, cameraDistance));
        initialPinchDistance = currentPinchDistance;
    }
}

function onTouchEnd(event) {
    event.preventDefault();

    for (const touch of event.changedTouches) {
        // Reset Joystick
        if (joystickActive && joystickContainer.contains(touch.target)) {
            joystickActive = false;
            joystickVector.set(0, 0);
            const nub = document.getElementById('joystick-nub');
            nub.style.transform = `translate(0px, 0px)`;
        }

        // Reset Camera Touch
        if (touch.identifier === cameraTouchIdentifier) {
            cameraTouchIdentifier = null;
        }
    }
}

function updateJoystick(touch) {
    const container = document.getElementById('joystick-container');
    const nub = document.getElementById('joystick-nub');
    const rect = container.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    let x = touch.clientX - centerX;
    let y = touch.clientY - centerY;

    const distance = Math.sqrt(x * x + y * y);
    const maxDistance = rect.width / 2;

    if (distance > maxDistance) {
        x = (x / distance) * maxDistance;
        y = (y / distance) * maxDistance;
    }

    nub.style.transform = `translate(${x}px, ${y}px)`;

    joystickVector.x = x / maxDistance;
    joystickVector.y = y / maxDistance;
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
    // --- Handle Joystick Movement ---
    else if (joystickActive) {
        targetPosition = null;
        playerVelocity.set(-joystickVector.x, 0, -joystickVector.y);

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
    isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

    const textureLoader = new THREE.TextureLoader();
    const playerTexture = textureLoader.load(characterData.imageUrl);
    const playerMaterial = new THREE.SpriteMaterial({ map: playerTexture, transparent: true });
    player = new THREE.Sprite(playerMaterial);
    player.isPlayer = true; // Identify this as the local player's sprite
    player.scale.set(playerSize, playerSize, playerSize);
    player.position.y = playerSize / 2;

    const gameContainer = document.getElementById('game-container');
    const joystickContainer = document.getElementById('joystick-container');

    // Add event listeners based on device type
    if (isTouchDevice) {
        gameContainer.addEventListener('touchstart', onTouchStart, { passive: false });
        gameContainer.addEventListener('touchmove', onTouchMove, { passive: false });
        gameContainer.addEventListener('touchend', onTouchEnd, { passive: false });
        gameContainer.addEventListener('touchcancel', onTouchEnd, { passive: false });
        joystickContainer.style.display = 'block';
    } else {
        gameContainer.addEventListener('click', onMouseClick, false);
        gameContainer.addEventListener('wheel', onMouseWheel, { passive: false });
    }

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