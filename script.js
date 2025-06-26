import * as THREE from 'three';

const room = new WebsimSocket();

// --- Global Variables ---
let scene, camera, renderer;
let player, playerVelocity = new THREE.Vector3();
const playerSpeed = 10.0;
const playerSize = 2;
let keys = {};
let gameStarted = false;
let selectedCharacter = null; // To hold data of a character being edited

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

    playButton.addEventListener('click', async () => {
        // Hide title, show creation
        titleScreen.style.display = 'none';
        creationScreen.style.display = 'flex';
        document.querySelector('header').style.display = 'block'; // Make sure header is visible

        // Fetch user's existing characters
        const currentUser = await window.websim.getCurrentUser();
        room.collection('character_v1').filter({ username: currentUser.username }).subscribe(renderExistingCharacters);

        // Start creation music
        const audioReady = await setupCreationAudio();
        if (audioReady) {
            playCreationAudio();
        }
    }, { once: true }); // Only allow this to be clicked once
}

function setupCharacterCreation() {
    const createButton = document.getElementById('create-character-btn');
    const resetButton = document.getElementById('reset-character-btn');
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

    let charactersCache = [];
    window.renderExistingCharacters = (characters) => {
        const listContainer = document.getElementById('existing-characters-list');
        const sectionContainer = document.getElementById('existing-characters-container');
        charactersCache = characters.reverse(); // Newest first

        if (charactersCache.length === 0) {
            sectionContainer.style.display = 'none';
            return;
        }

        sectionContainer.style.display = 'block';
        listContainer.innerHTML = ''; // Clear previous list

        charactersCache.forEach(char => {
            const card = document.createElement('div');
            card.className = 'character-card';
            card.dataset.characterId = char.id;

            const img = document.createElement('img');
            img.src = char.imageUrl;
            img.alt = `Preview of ${char.race} ${char.class}`;
            card.appendChild(img);
            
            const nameplate = document.createElement('div');
            nameplate.className = 'character-card-name';
            nameplate.textContent = char.name || 'Unnamed Hero';
            card.appendChild(nameplate);

            card.addEventListener('click', () => {
                selectCharacter(char);
                // Highlight selected card
                document.querySelectorAll('.character-card').forEach(c => c.classList.remove('selected'));
                card.classList.add('selected');
            });

            listContainer.appendChild(card);
        });
    };

    const creationInputs = document.querySelectorAll(
        '#character-name-input, #race-select, #class-select, #gender-select, #gender-custom-input, #hair-color, #eye-color, #skin-color, #top-color, #bottom-color, #top-pattern-input, #bottom-pattern-input'
    );

    let characterGenerated = false;
    let characterUrl = null;

    // Track which fields should trigger an image regeneration
    const appearanceInputs = new Set([
        'gender-select', 'gender-custom-input', 'hair-color', 'eye-color', 
        'skin-color', 'top-color', 'bottom-color', 'top-pattern-input', 'bottom-pattern-input'
    ]);
    let needsImageRegeneration = false;

    function resetToForge() {
         // If we were editing, fully reset to creation mode
        if (selectedCharacter) {
            document.querySelectorAll('.character-card').forEach(c => c.classList.remove('selected'));
            selectedCharacter = null;
        }

        // Re-enable fields
        document.getElementById('race-select').disabled = false;
        document.getElementById('class-select').disabled = false;
        
        // Reset form values
        document.getElementById('character-name-input').value = '';
        document.getElementById('race-select').value = 'Human';
        document.getElementById('class-select').value = 'Knight';
        document.getElementById('gender-select').value = 'Male';
        document.getElementById('gender-custom-container').style.display = 'none';
        document.getElementById('gender-custom-input').value = '';
        document.getElementById('hair-color').value = '#C0C0C0';
        document.getElementById('eye-color').value = '#5DADE2';
        document.getElementById('skin-color').value = '#F5CBA7';
        document.getElementById('top-color').value = '#922B21';
        document.getElementById('bottom-color').value = '#212F3D';
        document.getElementById('top-pattern-input').value = '';
        document.getElementById('bottom-pattern-input').value = '';


        placeholderText.style.display = 'block';
        previewImage.style.display = 'none';
        previewImage.src = '';
        promptDisplay.style.display = 'none';
        promptText.textContent = '';
        createButton.textContent = 'Forge Your Legacy';
        createButton.dataset.id = '';
        createButton.disabled = false;
        resetButton.style.display = 'none';
        characterGenerated = false;
        characterUrl = null;
        needsImageRegeneration = false; // Reset flag
    }

    resetButton.addEventListener('click', resetToForge);


    creationInputs.forEach(input => {
        // A change to any input while not in "play" mode should reset to "forge" mode.
        input.addEventListener('change', () => {
            if (createButton.textContent === 'Enter Aetheron') {
                // If the user just generated a hero and wants to change it before playing
                createButton.textContent = selectedCharacter ? 'Update Hero' : 'Forge Your Legacy';
                characterGenerated = false; 
            }
             // If this is an appearance-related input, flag for regeneration
            if (selectedCharacter && appearanceInputs.has(input.id)) {
                needsImageRegeneration = true;
            }
        });
        input.addEventListener('input', () => {
             if (createButton.textContent === 'Enter Aetheron') {
                createButton.textContent = selectedCharacter ? 'Update Hero' : 'Forge Your Legacy';
                characterGenerated = false;
            }
             if (selectedCharacter && appearanceInputs.has(input.id)) {
                needsImageRegeneration = true;
            }
        });
    });

    function selectCharacter(char) {
        selectedCharacter = char; // Set the character for editing

        // Populate form
        document.getElementById('character-name-input').value = char.name || '';
        document.getElementById('race-select').value = char.race || 'Human';
        document.getElementById('class-select').value = char.class || 'Knight';
        document.getElementById('gender-select').value = char.gender || 'Male';
        document.getElementById('gender-custom-container').style.display = 'none';
        document.getElementById('gender-custom-input').value = '';
        if (char.gender === 'Custom') {
            genderSelect.value = 'Custom';
            customGenderContainer.style.display = 'block';
            customGenderInput.value = char.gender || '';
        } else if (['Male', 'Female', 'Non-binary', 'Agender'].includes(char.gender)) {
            genderSelect.value = char.gender;
            customGenderContainer.style.display = 'none';
        }
        document.getElementById('hair-color').value = char.hairColor || '#C0C0C0';
        document.getElementById('eye-color').value = char.eyeColor || '#5DADE2';
        document.getElementById('skin-color').value = char.skinColor || '#F5CBA7';
        document.getElementById('top-color').value = char.topColor || '#922B21';
        document.getElementById('bottom-color').value = char.bottomColor || '#212F3D';
        document.getElementById('top-pattern-input').value = char.topPattern || '';
        document.getElementById('bottom-pattern-input').value = char.bottomPattern || '';

        // Update preview with existing character
        characterUrl = char.imageUrl;
        characterGenerated = true;

        previewImage.src = characterUrl;
        previewImage.style.display = 'block';
        promptText.textContent = char.prompt;
        promptDisplay.style.display = 'block';
        placeholderText.style.display = 'none';
        spinnerContainer.style.display = 'none';

        // Update button for editing
        createButton.textContent = 'Update Hero';
        createButton.dataset.id = char.id; // Store ID for update
        createButton.disabled = false;
        resetButton.style.display = 'inline-block';
        needsImageRegeneration = false; // Reset flag on new selection
    }

    createButton.addEventListener('click', async () => {
        // This is the "play" action, after a character is created or updated.
        if (characterGenerated && characterUrl && createButton.textContent === 'Enter Aetheron') {
            init(characterUrl);
            return;
        }

        const nameInput = document.getElementById('character-name-input');
        const characterName = nameInput.value.trim();

        if (!characterName) {
            alert("Please give your hero a name.");
            nameInput.focus();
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
            gender = customGenderInput.value || 'Unspecified';
        }
        const hairColor = document.getElementById('hair-color').value;
        const eyeColor = document.getElementById('eye-color').value;
        const skinColor = document.getElementById('skin-color').value;
        const topColor = document.getElementById('top-color').value;
        const bottomColor = document.getElementById('bottom-color').value;
        const topPattern = document.getElementById('top-pattern-input').value;
        const bottomPattern = document.getElementById('bottom-pattern-input').value;

        try {
            // Determine if we need to regenerate the image
            const isUpdate = !!createButton.dataset.id;
            if (!isUpdate || (isUpdate && needsImageRegeneration)) {
                // New step: Get color names from hex codes
                const colorHexes = { hairColor, eyeColor, skinColor, topColor, bottomColor };
                const nameCompletion = await websim.chat.completions.create({
                    messages: [{
                        role: "system",
                        content: `For each key-value pair in the user's JSON, where the value is a hex color code, provide a common English name for that color. Respond directly with a JSON object with the same keys, but with the color names as values. Example input: { "hairColor": "#FF0000" }. Example output: { "hairColor": "Red" }.`
                    }, { role: "user", content: JSON.stringify(colorHexes) }],
                    json: true,
                });
                const colorNames = JSON.parse(nameCompletion.content);

                let baseDescription = `A fantasy character sprite, viewed from a top-down isometric perspective. The character is a ${race} ${charClass}. The style is a clean 2D vector drawing with clear outlines, suitable for a sprite in a game. Photorealistic details.`;
                
                if (isUpdate && selectedCharacter.imageUrl) {
                    // Get a description from the existing image to preserve its style
                    const imageDescriptionCompletion = await websim.chat.completions.create({
                        messages: [{
                            role: "user",
                            content: [
                                { type: "text", text: `Describe the character in this image in a single sentence, focusing on their visual style, pose, and overall composition. Do not mention gender, race, class, or colors. This description will be used to generate a similar image.` },
                                { type: "image_url", image_url: { url: selectedCharacter.imageUrl } }
                            ]
                        }]
                    });
                    baseDescription = imageDescriptionCompletion.content;
                }
                
                // Construct the prompt for the AI
                let prompt = `${baseDescription} The character is a ${gender} ${race} ${charClass} with ${colorNames.hairColor} (${hairColor}) hair, ${colorNames.eyeColor} (${eyeColor}) eyes, and ${colorNames.skinColor} (${skinColor}) skin. `;
                prompt += `They are wearing a ${colorNames.topColor} (${topColor}) top`;
                if (topPattern) prompt += ` with ${topPattern}`;
                prompt += `, and ${colorNames.bottomColor} (${bottomColor}) bottoms`;
                if (bottomPattern) prompt += ` with ${bottomPattern}`;
                prompt += `.`;

                const finalPrompt = prompt;
                
                // Generate the image
                const imageGenResult = await websim.imageGen({ prompt: finalPrompt, transparent: true, aspect_ratio: "1:1" });
                const response = await fetch(imageGenResult.url);
                const blob = await response.blob();
                const file = new File([blob], "character_sprite.png", { type: "image/png" });
                const newImageUrl = await websim.upload(file);
            } else {
                // No regeneration needed, just use existing image and prompt
                const finalPrompt = selectedCharacter.prompt;
                const newImageUrl = selectedCharacter.imageUrl;
            }

            characterUrl = newImageUrl;

            const characterData = {
                name: characterName,
                race,
                class: charClass,
                gender,
                hairColor,
                eyeColor,
                skinColor,
                topColor,
                bottomColor,
                topPattern,
                bottomPattern,
                prompt: finalPrompt,
                imageUrl: characterUrl,
            };

            // Check if we are updating or creating
            if (createButton.dataset.id) {
                // UPDATE existing character
                await room.collection('character_v1').update(createButton.dataset.id, characterData);
                needsImageRegeneration = false; // Reset flag after successful update
            } else {
                // CREATE new character
                await room.collection('character_v1').create(characterData);
            }

            // 4. Show preview and update button to "Enter" state
            previewImage.src = characterUrl;
            previewImage.style.display = 'block';
            
            promptText.textContent = finalPrompt;
            promptDisplay.style.display = 'block';

            spinnerContainer.style.display = 'none';
            createButton.disabled = false;
            createButton.textContent = 'Enter Aetheron';
            resetButton.style.display = 'inline-block';
            characterGenerated = true;
            
            // Re-enable race/class if they were disabled for editing
            document.getElementById('race-select').disabled = false;
            document.getElementById('class-select').disabled = false;


        } catch (error) {
            console.error('Character generation/update failed:', error);
            spinnerContainer.style.display = 'none';
            placeholderText.textContent = 'Action failed. Please try again.';
            placeholderText.style.display = 'block';
            promptDisplay.style.display = 'none';
            createButton.disabled = false;
            createButton.textContent = selectedCharacter ? 'Update Hero' : 'Forge Your Legacy';
            resetButton.style.display = selectedCharacter ? 'inline-block' : 'none';
            characterGenerated = false;
            characterUrl = null;
            // Ensure disabled fields are re-enabled on failure during edit
            if (selectedCharacter) {
                 document.getElementById('race-select').disabled = false;
                 document.getElementById('class-select').disabled = false;
            }
        }
    });
}

// --- Start the App ---
document.querySelector('header').style.display = 'none'; // Hide header on title screen
setupTitleScreen();
setupCharacterCreation();