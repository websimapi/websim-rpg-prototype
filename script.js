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
    titleCamera.position.set(0, 8, 15);
    titleCamera.lookAt(0, 0, 0);
    
    // Renderer
    titleRenderer = new THREE.WebGLRenderer({ canvas: titleCanvas, antialias: true, alpha: true });
    titleRenderer.setSize(window.innerWidth, window.innerHeight);
    titleRenderer.setPixelRatio(window.devicePixelRatio);
    titleRenderer.shadowMap.enabled = true;
    titleRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
    
    // Enhanced Sky with gradient
    const skyGeometry = new THREE.SphereGeometry(200, 32, 32);
    const skyMaterial = new THREE.ShaderMaterial({
        uniforms: {
            time: { value: 0 },
            sunDirection: { value: new THREE.Vector3(0.5, 0.3, 0.8) }
        },
        side: THREE.BackSide,
        vertexShader: `
            varying vec3 vWorldPosition;
            void main() {
                vec4 worldPosition = modelMatrix * vec4(position, 1.0);
                vWorldPosition = worldPosition.xyz;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform float time;
            uniform vec3 sunDirection;
            varying vec3 vWorldPosition;
            
            void main() {
                vec3 direction = normalize(vWorldPosition);
                float sunset = max(0.0, dot(direction, sunDirection));
                
                // Sky gradient from horizon to zenith
                float horizonFactor = 1.0 - abs(direction.y);
                
                // Sunset colors
                vec3 horizonColor = mix(
                    vec3(1.0, 0.6, 0.3), // Orange
                    vec3(0.9, 0.4, 0.6), // Pink
                    sunset * horizonFactor
                );
                
                vec3 zenithColor = mix(
                    vec3(0.1, 0.3, 0.8), // Blue
                    vec3(0.2, 0.1, 0.4), // Purple
                    sunset * 0.5
                );
                
                vec3 skyColor = mix(zenithColor, horizonColor, horizonFactor);
                
                // Add sun glow
                float sunGlow = pow(max(0.0, dot(direction, sunDirection)), 8.0);
                skyColor += vec3(1.0, 0.9, 0.7) * sunGlow * 0.5;
                
                gl_FragColor = vec4(skyColor, 1.0);
            }
        `
    });
    const sky = new THREE.Mesh(skyGeometry, skyMaterial);
    titleScene.add(sky);
    
    // Sun
    const sunGeometry = new THREE.SphereGeometry(3, 16, 16);
    const sunMaterial = new THREE.MeshBasicMaterial({
        color: 0xFFFACD,
        emissive: 0xFFD700,
        emissiveIntensity: 0.8
    });
    const sun = new THREE.Mesh(sunGeometry, sunMaterial);
    sun.position.set(30, 15, 40);
    titleScene.add(sun);
    
    // Enhanced Lighting
    const ambientLight = new THREE.AmbientLight(0x404080, 0.4);
    titleScene.add(ambientLight);
    
    const sunLight = new THREE.DirectionalLight(0xFFE4B5, 1.2);
    sunLight.position.copy(sun.position);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 500;
    titleScene.add(sunLight);
    
    // Enhanced Ocean
    const oceanGeometry = new THREE.PlaneGeometry(200, 200, 128, 128);
    const oceanMaterial = new THREE.ShaderMaterial({
        uniforms: {
            time: { value: 0 },
            sunDirection: { value: new THREE.Vector3(0.5, 0.3, 0.8) },
            cameraPosition: { value: titleCamera.position }
        },
        transparent: true,
        vertexShader: `
            uniform float time;
            varying vec3 vPosition;
            varying vec3 vNormal;
            varying vec2 vUv;
            
            // Simple noise function
            float noise(vec2 p) {
                return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
            }
            
            void main() {
                vUv = uv;
                vPosition = position;
                
                // Create wave animation
                float wave1 = sin(position.x * 0.1 + time * 2.0) * 0.5;
                float wave2 = sin(position.z * 0.15 + time * 1.5) * 0.3;
                float wave3 = sin((position.x + position.z) * 0.08 + time * 2.5) * 0.2;
                
                vec3 newPosition = position;
                newPosition.y += wave1 + wave2 + wave3;
                
                // Calculate normal for lighting
                float dx = cos(position.x * 0.1 + time * 2.0) * 0.05;
                float dz = cos(position.z * 0.15 + time * 1.5) * 0.045;
                vNormal = normalize(vec3(-dx, 1.0, -dz));
                
                gl_Position = projectionMatrix * modelViewMatrix * vec4(newPosition, 1.0);
                vPosition = newPosition;
            }
        `,
        fragmentShader: `
            uniform float time;
            uniform vec3 sunDirection;
            uniform vec3 cameraPosition;
            varying vec3 vPosition;
            varying vec3 vNormal;
            varying vec2 vUv;
            
            void main() {
                vec3 normal = normalize(vNormal);
                vec3 viewDirection = normalize(cameraPosition - vPosition);
                
                // Water colors
                vec3 deepWater = vec3(0.0, 0.2, 0.4);
                vec3 shallowWater = vec3(0.0, 0.4, 0.6);
                
                // Fresnel effect
                float fresnel = pow(1.0 - max(0.0, dot(normal, viewDirection)), 2.0);
                
                // Sun reflection
                vec3 reflectedSun = reflect(-sunDirection, normal);
                float sunReflection = pow(max(0.0, dot(reflectedSun, viewDirection)), 32.0);
                
                // Foam effect
                float foam = smoothstep(0.4, 0.8, vPosition.y + 0.5);
                
                vec3 waterColor = mix(deepWater, shallowWater, fresnel);
                waterColor += vec3(1.0, 0.9, 0.7) * sunReflection * 0.8;
                waterColor += vec3(1.0) * foam * 0.3;
                
                float alpha = 0.85 + fresnel * 0.15;
                
                gl_FragColor = vec4(waterColor, alpha);
            }
        `
    });
    
    water = new THREE.Mesh(oceanGeometry, oceanMaterial);
    water.rotation.x = -Math.PI / 2;
    water.position.y = -2;
    water.receiveShadow = true;
    titleScene.add(water);
    
    // Enhanced Clouds
    createEnhancedClouds();
    
    // Start animation
    animateTitleScene();
}

function createEnhancedClouds() {
    for (let i = 0; i < 15; i++) {
        // Create cloud group for more complex shapes
        const cloudGroup = new THREE.Group();
        
        // Multiple spheres for more realistic cloud shapes
        for (let j = 0; j < 3 + Math.floor(Math.random() * 4); j++) {
            const size = 1.5 + Math.random() * 2.5;
            const cloudGeometry = new THREE.SphereGeometry(size, 16, 12);
            const cloudMaterial = new THREE.MeshLambertMaterial({
                color: 0xffffff,
                transparent: true,
                opacity: 0.8 + Math.random() * 0.2,
                emissive: 0x222244,
                emissiveIntensity: 0.1
            });
            
            const cloudPart = new THREE.Mesh(cloudGeometry, cloudMaterial);
            cloudPart.position.set(
                (Math.random() - 0.5) * 6,
                (Math.random() - 0.5) * 2,
                (Math.random() - 0.5) * 6
            );
            cloudPart.castShadow = true;
            cloudGroup.add(cloudPart);
        }
        
        cloudGroup.position.set(
            (Math.random() - 0.5) * 120,
            12 + Math.random() * 20,
            (Math.random() - 0.5) * 120
        );
        
        cloudGroup.userData = {
            speed: 0.01 + Math.random() * 0.02,
            direction: Math.random() * Math.PI * 2,
            bobSpeed: 0.5 + Math.random() * 0.5,
            bobAmount: 0.5 + Math.random() * 0.5
        };
        
        clouds.push(cloudGroup);
        titleScene.add(cloudGroup);
    }
}

function animateTitleScene() {
    titleAnimationId = requestAnimationFrame(animateTitleScene);
    
    const time = Date.now() * 0.001;
    
    // Update sky shader
    if (titleScene.children.find(child => child.material && child.material.uniforms)) {
        const skyMesh = titleScene.children.find(child => child.material && child.material.uniforms && child.material.uniforms.time);
        if (skyMesh) {
            skyMesh.material.uniforms.time.value = time;
        }
    }
    
    // Update ocean shader
    if (water && water.material.uniforms) {
        water.material.uniforms.time.value = time;
        water.material.uniforms.cameraPosition.value.copy(titleCamera.position);
    }
    
    // Animate enhanced clouds
    clouds.forEach(cloudGroup => {
        // Move clouds
        cloudGroup.position.x += Math.cos(cloudGroup.userData.direction) * cloudGroup.userData.speed;
        cloudGroup.position.z += Math.sin(cloudGroup.userData.direction) * cloudGroup.userData.speed;
        
        // Wrap around
        if (cloudGroup.position.x > 60) cloudGroup.position.x = -60;
        if (cloudGroup.position.x < -60) cloudGroup.position.x = 60;
        if (cloudGroup.position.z > 60) cloudGroup.position.z = -60;
        if (cloudGroup.position.z < -60) cloudGroup.position.z = 60;
        
        // Gentle bobbing
        cloudGroup.position.y += Math.sin(time * cloudGroup.userData.bobSpeed + cloudGroup.position.x * 0.05) * 0.02 * cloudGroup.userData.bobAmount;
        
        // Slow rotation
        cloudGroup.rotation.y += 0.001;
    });
    
    // Gentle camera movement
    titleCamera.position.x = Math.sin(time * 0.1) * 2;
    titleCamera.position.y = 8 + Math.sin(time * 0.15) * 1;
    titleCamera.lookAt(0, 0, 0);
    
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