import * as THREE from 'three';
import { stopCreationMusic } from './audio.js';
import { Sky } from 'three/addons/objects/Sky.js';

// --- Game Variables ---
let scene, camera, renderer, sky, sun;
let player, playerVelocity = new THREE.Vector3();
const playerSpeed = 10.0;
const playerSize = 2;
let keys = {};
let gameStarted = false;
let chatInputActive = false;
// New variables for click-to-move
let raycaster, mouse, targetPosition = null, ground;

// New variables for camera control
let cameraAzimuthAngle = 0; // For left/right rotation
let cameraPitchAngle = Math.atan2(15, 10); // For up/down tilt, based on initial offset
const cameraRotationSpeed = 1.5; // radians per second
const cameraPitchSpeed = 1.0; // radians per second
const minPitchAngle = 0.4; // Prevents looking straight down or through the ground
const maxPitchAngle = Math.PI / 2 - 0.2;

// New variables for zoom
const baseCameraDistance = Math.sqrt(15*15 + 10*10); // ~18
let cameraDistance = baseCameraDistance;
const minZoomDistance = 5;
const maxZoomDistance = 40;

// New variables for zoom
const baseCameraOffset = new THREE.Vector3(0, 15, 10);
let zoomLevel = 1.0;
const minZoom = 0.5;
const maxZoom = 3.0;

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
    updateChatBubbles();
    renderer.render(scene, camera);
}

// --- Click to Move ---
function onMouseClick(event) {
    // Don't move if typing in chat
    if (chatInputActive) return;

    // Calculate mouse position in normalized device coordinates (-1 to +1)
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = - (event.clientY / window.innerHeight) * 2 + 1;

    // Update the picking ray with the camera and mouse position
    raycaster.setFromCamera(mouse, camera);

    // Check for intersections with the ground plane
    const intersects = raycaster.intersectObject(ground);

    if (intersects.length > 0) {
        // A click on the ground was detected
        targetPosition = intersects[0].point;

        // --- Clamp target position to map bounds ---
        const mapSize = 200;
        const border = 10;
        const limit = (mapSize / 2) - border;
        targetPosition.x = Math.max(-limit, Math.min(limit, targetPosition.x));
        targetPosition.z = Math.max(-limit, Math.min(limit, targetPosition.z));
        
        // Keep the player sprite at its correct Y height, not on the ground plane itself
        targetPosition.y = player.position.y;
    }
}

// --- Zoom with Mouse Wheel ---
function onMouseWheel(event) {
    // Prevent the default scrolling behavior of the page.
    event.preventDefault();

    // Don't zoom if the user is typing in the chat input.
    if (chatInputActive) return;

    // Adjust the zoom level based on the scroll direction.
    cameraDistance += event.deltaY * 0.05;

    // Clamp the zoom level to ensure it stays within the defined min/max range.
    cameraDistance = Math.max(minZoomDistance, Math.min(maxZoomDistance, cameraDistance));
}

// --- Player & Camera Movement ---
function updatePlayer(deltaTime) {
    const previousPosition = player.position.clone();
    
    // --- Handle Keyboard Input ---
    const isMovingWithKeys = !chatInputActive && (keys['w'] || keys['s'] || keys['a'] || keys['d']);

    // Keyboard movement (WASD only)
    if (isMovingWithKeys) {
        targetPosition = null; // Cancel click-to-move
        playerVelocity.set(0, 0, 0);
        if (keys['w']) playerVelocity.z -= 1;
        if (keys['s']) playerVelocity.z += 1;
        if (keys['a']) playerVelocity.x -= 1;
        if (keys['d']) playerVelocity.x += 1;

        if (playerVelocity.lengthSq() > 0) {
            // Rotate the movement vector to be relative to the camera's horizontal rotation
            playerVelocity.applyAxisAngle(new THREE.Vector3(0, 1, 0), cameraAzimuthAngle);
            
            playerVelocity.normalize().multiplyScalar(playerSpeed * deltaTime);
            player.position.add(playerVelocity);
        }
    } 
    // If no keyboard input, check for click-to-move target
    else if (targetPosition) {
        const direction = targetPosition.clone().sub(player.position);
        const distanceToTarget = direction.length();

        if (distanceToTarget < 0.1) {
            // Arrived at destination
            targetPosition = null;
        } else {
            const moveStep = playerSpeed * deltaTime;
            // Move by one step, but don't overshoot the target
            player.position.add(direction.normalize().multiplyScalar(Math.min(moveStep, distanceToTarget)));
        }
    }
    
    // --- Clamp player position to map bounds ---
    const mapSize = 200;
    const border = 10;
    const limit = (mapSize / 2) - border;
    player.position.x = Math.max(-limit, Math.min(limit, player.position.x));
    player.position.z = Math.max(-limit, Math.min(limit, player.position.z));
    
    // --- Update Camera ---
    // Camera rotation and pitch from arrow keys
    if (!chatInputActive) {
        if (keys['arrowleft']) {
            cameraAzimuthAngle += cameraRotationSpeed * deltaTime;
        }
        if (keys['arrowright']) {
            cameraAzimuthAngle -= cameraRotationSpeed * deltaTime;
        }
        if (keys['arrowup']) {
            cameraPitchAngle += cameraPitchSpeed * deltaTime;
        }
        if (keys['arrowdown']) {
            cameraPitchAngle -= cameraPitchSpeed * deltaTime;
        }
        cameraPitchAngle = Math.max(minPitchAngle, Math.min(maxPitchAngle, cameraPitchAngle));
    }
    
    // Calculate camera position based on angles and distance
    const cameraOffset = new THREE.Vector3(
        cameraDistance * Math.cos(cameraPitchAngle), // Horizontal distance component
        cameraDistance * Math.sin(cameraPitchAngle), // Vertical distance component
        0
    );
    
    // Swapping components and creating the final offset from player
    const finalOffset = new THREE.Vector3(
        0,
        cameraOffset.y,
        cameraOffset.x
    );

    // Apply the azimuthal (horizontal) rotation
    finalOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), cameraAzimuthAngle);
    
    camera.position.copy(player.position).add(finalOffset);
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

// --- Chat Bubble Logic ---
function createChatBubble(text) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    
    // --- Configuration ---
    const fontSize = 24; // Smaller text for better multiline support
    const fontFamily = 'Arial';
    const padding = 20; // More padding for a less crowded look
    const maxWidth = 300; // Max bubble width in pixels before wrapping
    const lineHeight = fontSize * 1.2;
    const maxLines = 3;
    const borderRadius = 15;
    const bubbleHeightInWorldUnits = 1.5; // Controls the bubble's perceived height in the game world

    context.font = `bold ${fontSize}px ${fontFamily}`;

    // --- Text Wrapping Logic ---
    const words = text.split(' ');
    let lines = [];
    let currentLine = '';

    for (let i = 0; i < words.length; i++) {
        let testLine = currentLine + words[i] + ' ';
        // For the last word, don't add a space
        if (i === words.length - 1) {
            testLine = currentLine + words[i];
        }
        
        const metrics = context.measureText(testLine);
        const testWidth = metrics.width;
        
        if (testWidth > maxWidth && currentLine.length > 0) {
            lines.push(currentLine.trim());
            currentLine = words[i] + ' ';
        } else {
            currentLine = testLine;
        }
    }
    lines.push(currentLine.trim());

    // Truncate to max lines and add ellipsis if needed
    if (lines.length > maxLines) {
        lines = lines.slice(0, maxLines);
        let lastLine = lines[maxLines - 1];
        lines[maxLines - 1] = lastLine.slice(0, -3) + '...';
    }

    // --- Canvas Sizing ---
    let actualWidth = 0;
    lines.forEach(line => {
        actualWidth = Math.max(actualWidth, context.measureText(line).width);
    });
    
    canvas.width = actualWidth + padding * 2;
    canvas.height = (lines.length * lineHeight) - (lineHeight - fontSize) + padding * 2;

    // --- Drawing ---
    // Background
    context.fillStyle = 'rgba(0, 0, 0, 0.7)';
    context.strokeStyle = 'white';
    context.lineWidth = 2; // Thinner border
    context.roundRect(0, 0, canvas.width, canvas.height, borderRadius);
    context.fill();
    context.stroke();

    // Text - re-apply settings as canvas resize can reset them
    context.font = `bold ${fontSize}px ${fontFamily}`;
    context.fillStyle = 'white';
    context.textAlign = 'center';
    context.textBaseline = 'top';

    const textX = canvas.width / 2;
    let textY = padding;

    for (const line of lines) {
        context.fillText(line, textX, textY);
        textY += lineHeight;
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;

    const material = new THREE.SpriteMaterial({ map: texture, transparent: true });
    const sprite = new THREE.Sprite(material);
    
    const aspect = canvas.width / canvas.height;
    sprite.scale.set(aspect * bubbleHeightInWorldUnits, bubbleHeightInWorldUnits, 1);
    
    return sprite;
}

function showChatBubble(clientId, text) {
    let targetObject;
    if (clientId === room.clientId) {
        targetObject = player;
    } else if (players[clientId]) {
        targetObject = players[clientId].sprite;
    } else {
        return; // Player not found
    }

    // Remove existing chat bubble if any
    if (targetObject.chatBubble) {
        scene.remove(targetObject.chatBubble);
        targetObject.chatBubble.material.map.dispose();
        targetObject.chatBubble.material.dispose();
    }

    const chatBubble = createChatBubble(text);
    targetObject.chatBubble = chatBubble;
    targetObject.chatBubble.createdAt = Date.now();
    scene.add(chatBubble);
}

function updateChatBubbles() {
    const allPlayerSprites = { ...Object.values(players).map(p => p.sprite), [room.clientId]: player };
    const now = Date.now();
    const bubbleDuration = 7000; // 7 seconds
    const fadeDuration = 1000; // Last 1 second is for fading out

    for (const clientId in allPlayerSprites) {
        const sprite = allPlayerSprites[clientId];
        if (sprite && sprite.chatBubble) {
            // Position bubble above player
            sprite.chatBubble.position.copy(sprite.position);
            sprite.chatBubble.position.y += playerSize * 1.5;

            const elapsedTime = now - sprite.chatBubble.createdAt;

            if (elapsedTime > bubbleDuration) {
                // Time's up, remove the bubble
                scene.remove(sprite.chatBubble);
                if (sprite.chatBubble.material.map) sprite.chatBubble.material.map.dispose();
                sprite.chatBubble.material.dispose();
                sprite.chatBubble = null;
            } else if (elapsedTime > bubbleDuration - fadeDuration) {
                // Time to fade out
                const timeToFade = bubbleDuration - elapsedTime;
                sprite.chatBubble.material.opacity = Math.max(0, timeToFade / fadeDuration);
            }
        }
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
            if (players[clientId].sprite.chatBubble) {
                scene.remove(players[clientId].sprite.chatBubble);
                if (players[clientId].sprite.chatBubble.material.map) {
                    players[clientId].sprite.chatBubble.material.map.dispose();
                }
                players[clientId].sprite.chatBubble.material.dispose();
            }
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
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.5;
    gameContainer.insertBefore(renderer.domElement, gameContainer.firstChild);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 1.5);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 1024;
    directionalLight.shadow.mapSize.height = 1024;
    scene.add(directionalLight);

    // Sky and Sun
    sky = new Sky();
    sky.scale.setScalar(450000);
    scene.add(sky);

    sun = new THREE.Vector3();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    let renderTarget;
    
    function updateSun() {
        const effectController = {
            turbidity: 10,
            rayleigh: 3,
            mieCoefficient: 0.005,
            mieDirectionalG: 0.7,
            elevation: 2, // low in the sky, like dusk
            azimuth: 180, // from behind
        };

        const uniforms = sky.material.uniforms;
        uniforms['turbidity'].value = effectController.turbidity;
        uniforms['rayleigh'].value = effectController.rayleigh;
        uniforms['mieCoefficient'].value = effectController.mieCoefficient;
        uniforms['mieDirectionalG'].value = effectController.mieDirectionalG;

        const phi = THREE.MathUtils.degToRad(90 - effectController.elevation);
        const theta = THREE.MathUtils.degToRad(effectController.azimuth);

        sun.setFromSphericalCoords(1, phi, theta);

        uniforms['sunPosition'].value.copy(sun);

        directionalLight.position.copy(sun).multiplyScalar(50);

        if (renderTarget !== undefined) renderTarget.dispose();
        
        const skyScene = new THREE.Scene();
        skyScene.add(sky);
        renderTarget = pmremGenerator.fromScene(skyScene);
        
        scene.environment = renderTarget.texture;
        scene.background = renderTarget.texture; // Use the same texture for the background
    }

    updateSun();

    // Ground
    const groundTexture = textureLoader.load('ground-texture.png');
    groundTexture.wrapS = THREE.RepeatWrapping;
    groundTexture.wrapT = THREE.RepeatWrapping;
    groundTexture.repeat.set(50, 50);
    const groundMaterial = new THREE.MeshStandardMaterial({ map: groundTexture });
    const groundGeometry = new THREE.PlaneGeometry(200, 200);
    ground = new THREE.Mesh(groundGeometry, groundMaterial);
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

    // Raycaster for click-to-move
    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();

    // Initialize multiplayer connection
    await room.initialize();
    
    // Handle chat messages - chain with existing handler from chat-ui.js
    const originalOnMessage = room.onmessage;
    room.onmessage = (event) => {
        if (typeof originalOnMessage === 'function') {
            originalOnMessage(event);
        }

        if (event.data.type === 'chat') {
            const { clientId, text, voiceUrl } = event.data;
            showChatBubble(clientId, text);
        }
    };

    // Set initial presence for this client
    room.updatePresence({
        x: player.position.x,
        y: player.position.y,
        z: player.position.z,
        spriteUrl: characterData.imageUrl,
        name: characterData.name,
        voiceUrl: characterData.voiceUrl
    });

    // Subscribe to presence changes
    room.subscribePresence(handlePresenceUpdate);

    // Immediately process any players already in the room
    handlePresenceUpdate();

    // Event Listeners
    renderer.domElement.addEventListener('click', onMouseClick, false);
    renderer.domElement.addEventListener('wheel', onMouseWheel, { passive: false });
    window.addEventListener('resize', onWindowResize, false);
    
    document.addEventListener('keydown', (event) => {
        if (chatInputActive && event.key === 'Escape') {
            document.getElementById('chat-input').blur();
        }
        keys[event.key.toLowerCase()] = true;
    });
    document.addEventListener('keyup', (event) => (keys[event.key.toLowerCase()] = false));

    const chatInput = document.getElementById('chat-input');
    chatInput.addEventListener('focus', () => chatInputActive = true);
    chatInput.addEventListener('blur', () => chatInputActive = false);
}