import * as THREE from 'three';

// --- Global Variables ---
let scene, camera, renderer;
let player, playerVelocity = new THREE.Vector3();
const playerSpeed = 10.0;
const playerSize = 2;
let keys = {};
let gameStarted = false;

// Title screen 3D scene variables
let titleScene, titleCamera, titleRenderer;
let water, clouds = [];
let titleAnimationId;

// --- Audio Variables ---
let creationAudioContext;
let creationAudioBuffer;
let creationAudioSource;
let creationAudioGain;
let creationAudioLoopTimeout;
const creationAudioFadeInTime = 10;
const creationAudioFadeOutTime = 15;
const creationAudioDuration = 95;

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

// --- Title Screen 3D Scene ---
function initTitleScene() {
    const titleCanvas = document.getElementById('title-canvas');
    
    // Scene
    titleScene = new THREE.Scene();
    
    // Camera
    titleCamera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    titleCamera.position.set(0, 5, 10);
    titleCamera.lookAt(0, 0, 0);
    
    // Renderer
    titleRenderer = new THREE.WebGLRenderer({ canvas: titleCanvas, antialias: true, alpha: true });
    titleRenderer.setSize(window.innerWidth, window.innerHeight);
    titleRenderer.setPixelRatio(window.devicePixelRatio);
    
    // Lighting
    const ambientLight = new THREE.AmbientLight(0x404080, 0.6);
    titleScene.add(ambientLight);
    
    const directionalLight = new THREE.DirectionalLight(0x87CEEB, 1);
    directionalLight.position.set(10, 10, 5);
    titleScene.add(directionalLight);
    
    // Water
    const waterGeometry = new THREE.PlaneGeometry(100, 100, 32, 32);
    const waterMaterial = new THREE.MeshPhongMaterial({
        color: 0x006994,
        transparent: true,
        opacity: 0.8,
        shininess: 100
    });
    water = new THREE.Mesh(waterGeometry, waterMaterial);
    water.rotation.x = -Math.PI / 2;
    water.position.y = -2;
    titleScene.add(water);
    
    // Create animated water effect
    const waterVertices = water.geometry.attributes.position;
    water.userData = { originalVertices: waterVertices.array.slice() };
    
    // Clouds
    createClouds();
    
    // Sky gradient
    const skyGeometry = new THREE.SphereGeometry(50, 32, 32);
    const skyMaterial = new THREE.MeshBasicMaterial({
        color: 0x87CEEB,
        side: THREE.BackSide,
        transparent: true,
        opacity: 0.8
    });
    const sky = new THREE.Mesh(skyGeometry, skyMaterial);
    titleScene.add(sky);
    
    // Start animation
    animateTitleScene();
}

function createClouds() {
    for (let i = 0; i < 20; i++) {
        const cloudGeometry = new THREE.SphereGeometry(2 + Math.random() * 3, 8, 6);
        const cloudMaterial = new THREE.MeshLambertMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.7 + Math.random() * 0.3
        });
        const cloud = new THREE.Mesh(cloudGeometry, cloudMaterial);
        
        cloud.position.set(
            (Math.random() - 0.5) * 80,
            8 + Math.random() * 15,
            (Math.random() - 0.5) * 80
        );
        
        cloud.userData = {
            speed: 0.02 + Math.random() * 0.03,
            direction: Math.random() * Math.PI * 2
        };
        
        clouds.push(cloud);
        titleScene.add(cloud);
    }
}

function animateTitleScene() {
    titleAnimationId = requestAnimationFrame(animateTitleScene);
    
    const time = Date.now() * 0.001;
    
    // Animate water
    if (water && water.userData.originalVertices) {
        const vertices = water.geometry.attributes.position;
        const originalVertices = water.userData.originalVertices;
        
        for (let i = 0; i < vertices.count; i++) {
            const x = originalVertices[i * 3];
            const z = originalVertices[i * 3 + 2];
            
            vertices.setY(i, 
                Math.sin(x * 0.1 + time * 2) * 0.3 + 
                Math.cos(z * 0.1 + time * 1.5) * 0.2
            );
        }
        vertices.needsUpdate = true;
    }
    
    // Animate clouds
    clouds.forEach(cloud => {
        cloud.position.x += Math.cos(cloud.userData.direction) * cloud.userData.speed;
        cloud.position.z += Math.sin(cloud.userData.direction) * cloud.userData.speed;
        
        // Wrap around
        if (cloud.position.x > 40) cloud.position.x = -40;
        if (cloud.position.x < -40) cloud.position.x = 40;
        if (cloud.position.z > 40) cloud.position.z = -40;
        if (cloud.position.z < -40) cloud.position.z = 40;
        
        // Gentle bobbing
        cloud.position.y += Math.sin(time + cloud.position.x * 0.1) * 0.01;
    });
    
    // Render
    titleRenderer.render(titleScene, titleCamera);
}

function cleanupTitleScene() {
    if (titleAnimationId) {
        cancelAnimationFrame(titleAnimationId);
        titleAnimationId = null;
    }
    
    if (titleRenderer) {
        titleRenderer.dispose();
        titleRenderer = null;
    }
    
    clouds = [];
    water = null;
    titleScene = null;
    titleCamera = null;
}

function onTitleWindowResize() {
    if (titleCamera && titleRenderer) {
        titleCamera.aspect = window.innerWidth / window.innerHeight;
        titleCamera.updateProjectionMatrix();
        titleRenderer.setSize(window.innerWidth, window.innerHeight);
    }
}

// --- Initialization ---
function init(playerSpriteUrl) {
    if (creationAudioContext) { // Stop creation music when game starts
        stopCreationAudio();
    }
    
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
    renderer = new THREE.WebGLRenderer({ antialias: true });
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
}

// --- Window Resize ---
function onWindowResize() {
    if (!camera || !renderer) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// --- Menu Music Control ---
async function setupCreationAudio() {
    if (!creationAudioContext) {
        creationAudioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (!creationAudioBuffer) {
        try {
            const response = await fetch('legacy_of_the_first_light.ogg');
            const arrayBuffer = await response.arrayBuffer();
            creationAudioBuffer = await creationAudioContext.decodeAudioData(arrayBuffer);
        } catch (error) {
            console.error("Failed to load or decode audio file:", error);
            return false;
        }
    }
    return true;
}

function playCreationAudio() {
    if (!creationAudioBuffer || !creationAudioContext) return;
    
    if (creationAudioContext.state === 'suspended') {
        creationAudioContext.resume();
    }

    creationAudioSource = creationAudioContext.createBufferSource();
    creationAudioSource.buffer = creationAudioBuffer;
    
    creationAudioGain = creationAudioContext.createGain();
    
    creationAudioSource.connect(creationAudioGain);
    creationAudioGain.connect(creationAudioContext.destination);

    const now = creationAudioContext.currentTime;
    
    // Set initial gain to 0
    creationAudioGain.gain.setValueAtTime(0, now);
    // Fade in
    creationAudioGain.gain.linearRampToValueAtTime(1, now + creationAudioFadeInTime);
    // Schedule fade out
    const fadeOutStartTime = now + creationAudioDuration - creationAudioFadeOutTime;
    creationAudioGain.gain.setValueAtTime(1, fadeOutStartTime > now ? fadeOutStartTime : now); // Ensure it doesn't schedule in the past
    creationAudioGain.gain.linearRampToValueAtTime(0, now + creationAudioDuration);

    creationAudioSource.start(0);

    // Schedule next loop
    clearTimeout(creationAudioLoopTimeout);
    creationAudioLoopTimeout = setTimeout(playCreationAudio, creationAudioDuration * 1000);
}

function stopCreationAudio() {
    clearTimeout(creationAudioLoopTimeout);
    if (creationAudioSource) {
        creationAudioSource.stop();
        creationAudioSource.disconnect();
        creationAudioSource = null;
    }
}

// --- Legacy In-Game Music Control (unused for now) ---
const musicToggleButton = document.getElementById('music-toggle');
let audioContext;
let audioBuffer;
let sourceNode;
let isPlaying = false;

async function setupAudio() {
    if (!audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (!audioBuffer) {
        try {
            const response = await fetch('ambient-music.mp3');
            const arrayBuffer = await response.arrayBuffer();
            audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
        } catch (error) {
            console.error("Failed to load or decode audio file:", error);
        }
    }
}

function playAudio() {
    if (audioContext.state === 'suspended') {
        audioContext.resume();
    }
    sourceNode = audioContext.createBufferSource();
    sourceNode.buffer = audioBuffer;
    sourceNode.loop = true;
    sourceNode.connect(audioContext.destination);
    sourceNode.start();
    isPlaying = true;
    musicToggleButton.classList.add('playing');
    musicToggleButton.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="feather feather-volume-x"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>`;
}

function stopAudio() {
    if (sourceNode) {
        sourceNode.stop();
        sourceNode.disconnect();
        sourceNode = null;
    }
    isPlaying = false;
    musicToggleButton.classList.remove('playing');
    musicToggleButton.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="feather feather-volume-2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>`;
}

musicToggleButton.addEventListener('click', async () => {
    if (!audioContext) {
        await setupAudio();
    }
    
    if (isPlaying) {
        stopAudio();
    } else {
        if (audioBuffer) {
            playAudio();
        }
    }
});

// --- UI Flow & Character Creation ---
function setupTitleScreen() {
    const playButton = document.getElementById('play-button');
    const titleScreen = document.getElementById('title-screen');
    const creationScreen = document.getElementById('character-creation-screen');

    // Initialize title scene
    initTitleScene();
    
    // Add resize listener for title scene
    window.addEventListener('resize', onTitleWindowResize);

    playButton.addEventListener('click', async () => {
        // Clean up title scene
        cleanupTitleScene();
        window.removeEventListener('resize', onTitleWindowResize);
        
        // Hide title, show creation
        titleScreen.style.display = 'none';
        creationScreen.style.display = 'flex';
        document.querySelector('header').style.display = 'block'; // Make sure header is visible

        // Start creation music
        const audioReady = await setupCreationAudio();
        if (audioReady) {
            playCreationAudio();
        }
    }, { once: true }); // Only allow this to be clicked once
}

function setupCharacterCreation() {
    const createButton = document.getElementById('create-character-btn');
    const previewImage = document.getElementById('preview-image');
    const spinnerContainer = document.querySelector('#character-preview .spinner-container');
    const placeholderText = document.querySelector('#character-preview .placeholder-text');
    const promptDisplay = document.getElementById('prompt-display');
    const promptText = document.getElementById('prompt-text');

    const genderSelect = document.getElementById('gender-select');
    const customGenderContainer = document.getElementById('gender-custom-container');
    const customGenderInput = document.getElementById('gender-custom-input');

    genderSelect.addEventListener('change', () => {
        if (genderSelect.value === 'Custom') {
            customGenderContainer.style.display = 'block';
        } else {
            customGenderContainer.style.display = 'none';
        }
    });

    const creationInputs = document.querySelectorAll(
        '#race-select, #class-select, #gender-select, #gender-custom-input, #hair-color, #eye-color, #skin-color, #top-color, #bottom-color, #top-pattern-input, #bottom-pattern-input'
    );

    let characterGenerated = false;
    let characterUrl = null;

    function resetToForge() {
        if (!characterGenerated) return;

        placeholderText.style.display = 'block';
        previewImage.style.display = 'none';
        previewImage.src = '';
        promptDisplay.style.display = 'none';
        promptText.textContent = '';
        createButton.textContent = 'Forge Your Legacy';
        createButton.disabled = false;
        characterGenerated = false;
        characterUrl = null;
        // The main event listener will now handle the forging process again
    }

    creationInputs.forEach(input => {
        input.addEventListener('change', resetToForge);
        input.addEventListener('input', resetToForge); // For text and color inputs
    });

    createButton.addEventListener('click', async () => {
        if (characterGenerated && characterUrl) {
            init(characterUrl);
            return;
        }

        // Show spinner, hide placeholder/image
        spinnerContainer.style.display = 'flex';
        placeholderText.style.display = 'none';
        previewImage.style.display = 'none';
        promptDisplay.style.display = 'none';
        createButton.disabled = true;
        createButton.textContent = 'FORGING...';


        // 1. Collect all data from inputs
        const race = document.getElementById('race-select').value;
        const charClass = document.getElementById('class-select').value;
        let gender = genderSelect.value;
        if (gender === 'Custom') {
            gender = customGenderInput.value || 'Unspecified'; // Use input or a default
        }
        const hairColor = document.getElementById('hair-color').value;
        const eyeColor = document.getElementById('eye-color').value;
        const skinColor = document.getElementById('skin-color').value;
        const topColor = document.getElementById('top-color').value;
        const bottomColor = document.getElementById('bottom-color').value;
        const topPattern = document.getElementById('top-pattern-input').value;
        const bottomPattern = document.getElementById('bottom-pattern-input').value;

        try {
            // New step: Get color names from hex codes
            const colorHexes = {
                hairColor,
                eyeColor,
                skinColor,
                topColor,
                bottomColor
            };

            const nameCompletion = await websim.chat.completions.create({
                messages: [{
                    role: "system",
                    content: `For each key-value pair in the user's JSON, where the value is a hex color code, provide a common English name for that color. Respond directly with a JSON object with the same keys, but with the color names as values. Example input: { "hairColor": "#FF0000" }. Example output: { "hairColor": "Red" }.`
                }, {
                    role: "user",
                    content: JSON.stringify(colorHexes)
                }],
                json: true,
            });

            const colorNames = JSON.parse(nameCompletion.content);

            // 2. Construct the prompt for the AI
            let prompt = `A fantasy character sprite, ${gender} ${race} ${charClass}, viewed from a top-down isometric perspective. The character has ${colorNames.hairColor} (${hairColor}) hair, ${colorNames.eyeColor} (${eyeColor}) eyes, and ${colorNames.skinColor} (${skinColor}) skin. `;
            prompt += `They are wearing a ${colorNames.topColor} (${topColor}) top`;
            if (topPattern) prompt += ` with ${topPattern}`;
            prompt += `, and ${colorNames.bottomColor} (${bottomColor}) bottoms`;
            if (bottomPattern) prompt += ` with ${bottomPattern}`;
            prompt += `. The style is a clean 2D vector drawing with clear outlines, suitable for a sprite in a game. Photorealistic details.`;
            
            // 3. Generate the image
            const result = await websim.imageGen({
                prompt: prompt,
                transparent: true,
                aspect_ratio: "1:1"
            });
            characterUrl = result.url;

            // 4. Show preview and update button to "Enter" state
            previewImage.src = characterUrl;
            previewImage.style.display = 'block';
            
            promptText.textContent = prompt;
            promptDisplay.style.display = 'block';

            spinnerContainer.style.display = 'none';
            createButton.disabled = false;
            createButton.textContent = 'Enter Aetheron';
            characterGenerated = true;

        } catch (error) {
            console.error('Character generation failed:', error);
            spinnerContainer.style.display = 'none';
            placeholderText.textContent = 'Generation failed. Please try again.';
            placeholderText.style.display = 'block';
            promptDisplay.style.display = 'none';
            createButton.disabled = false;
            createButton.textContent = 'Forge Your Legacy';
            characterGenerated = false;
            characterUrl = null;
        }
    });
}

// --- Start the App ---
document.querySelector('header').style.display = 'none'; // Hide header on title screen
setupTitleScreen();
setupCharacterCreation();