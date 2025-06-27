import { initGame } from './game.js';
import { previewVoice } from './audio.js';

const room = new WebsimSocket();

// --- Module-level state for Character Creation ---
let charactersCache = [];
let selectedCharacter = null;
let characterGenerated = false;
let characterUrl = null;
let needsImageRegeneration = false;

function resetCreationForm() {
    // Reset state
    selectedCharacter = null;
    characterGenerated = false;
    characterUrl = null;
    needsImageRegeneration = false;

    // Deselect cards
    document.querySelectorAll('.character-card.selected').forEach(c => c.classList.remove('selected'));

    // Reset UI elements
    const createButton = document.getElementById('create-character-btn');
    const previewImage = document.getElementById('preview-image');
    const promptDisplay = document.getElementById('prompt-display');
    const placeholderText = document.querySelector('#character-preview .placeholder-text');
    const spinnerContainer = document.querySelector('#character-preview .spinner-container');
    const playAsButton = document.getElementById('play-as-character-btn');
    const customGenderContainer = document.getElementById('gender-custom-container');

    document.getElementById('character-creation-form').reset();
    
    // Explicitly reset color inputs to default values
    document.getElementById('hair-color').value = '#C0C0C0';
    document.getElementById('eye-color').value = '#5DADE2';
    document.getElementById('skin-color').value = '#F5CBA7';
    document.getElementById('top-color').value = '#922B21';
    document.getElementById('bottom-color').value = '#212F3D';
    document.getElementById('voice-select').value = 'none';

    customGenderContainer.style.display = 'none';
    previewImage.style.display = 'none';
    previewImage.src = '';
    promptDisplay.parentElement.style.display = 'none';
    spinnerContainer.style.display = 'none';
    placeholderText.style.display = 'block';
    placeholderText.textContent = 'Your hero awaits...';
    
    playAsButton.disabled = true;
    playAsButton.onclick = null;

    createButton.textContent = 'Forge Your Legacy';
    createButton.dataset.id = '';
    createButton.disabled = false;
    
    document.getElementById('race-select').disabled = false;
    document.getElementById('class-select').disabled = false;
    document.getElementById('voice-select').disabled = false;
}

function renderExistingCharacters(characters) {
    const listContainer = document.getElementById('existing-characters-list');
    const sectionContainer = document.getElementById('existing-characters-container');
    const messageEl = document.getElementById('character-list-message');
    charactersCache = characters.reverse();

    if (charactersCache.length === 0) {
        // Keep section visible, but show a message instead of the carousel
        listContainer.style.display = 'none';
        messageEl.textContent = 'You have not created any heroes yet.';
        messageEl.style.display = 'block';
        return;
    }
    
    messageEl.style.display = 'none';
    listContainer.style.display = 'flex';
    sectionContainer.style.display = 'block';
    listContainer.innerHTML = '';

    const placeholderCard = document.createElement('div');
    placeholderCard.className = 'character-card placeholder';
    placeholderCard.innerHTML = `<p>Your Heroes</p>`;
    // listContainer.appendChild(placeholderCard); // Optional: decide if this is needed

    charactersCache.forEach(char => {
        const card = document.createElement('div');
        card.className = 'character-card';
        card.dataset.characterId = char.id;

        const img = document.createElement('img');
        img.src = char.imageUrl;
        img.alt = `Preview of ${char.name}`;
        card.appendChild(img);
        
        const nameplate = document.createElement('div');
        nameplate.className = 'character-card-name';
        nameplate.textContent = char.name || 'Unnamed Hero';
        card.appendChild(nameplate);

        card.addEventListener('click', () => {
            document.querySelectorAll('.character-card').forEach(c => c.classList.remove('selected'));
            card.classList.add('selected');
            const characterData = charactersCache.find(c => c.id === char.id);
            if(characterData) {
                populateFormForEdit(characterData);
            }
        });

        listContainer.appendChild(card);
    });
}

function populateFormForEdit(char) {
    // Set module-level state for the selected character
    selectedCharacter = char;
    characterGenerated = true;
    characterUrl = char.imageUrl;
    needsImageRegeneration = false; 

    // Get form elements
    const createButton = document.getElementById('create-character-btn');
    const genderSelect = document.getElementById('gender-select');
    const customGenderContainer = document.getElementById('gender-custom-container');
    const customGenderInput = document.getElementById('gender-custom-input');
    const previewImage = document.getElementById('preview-image');
    const promptText = document.getElementById('prompt-text');
    const essenceContainer = document.getElementById('essence-container');
    const placeholderText = document.querySelector('#character-preview .placeholder-text');
    const spinnerContainer = document.querySelector('#character-preview .spinner-container');

    // Populate form fields
    document.getElementById('character-name-input').value = char.name || '';
    document.getElementById('race-select').value = char.race || 'Human';
    document.getElementById('class-select').value = char.class || 'Knight';
    document.getElementById('race-select').disabled = true;
    document.getElementById('class-select').disabled = true;
    document.getElementById('voice-select').value = char.voiceUrl || 'none';
    document.getElementById('voice-select').disabled = true;

    const standardGenders = ['Male', 'Female', 'Non-binary', 'Agender'];
    if (standardGenders.includes(char.gender)) {
        genderSelect.value = char.gender;
        customGenderContainer.style.display = 'none';
    } else {
        genderSelect.value = 'Custom';
        customGenderInput.value = char.gender || '';
        customGenderContainer.style.display = 'block';
    }

    document.getElementById('hair-color').value = char.hairColor || '#C0C0C0';
    document.getElementById('eye-color').value = char.eyeColor || '#5DADE2';
    document.getElementById('skin-color').value = char.skinColor || '#F5CBA7';
    document.getElementById('top-color').value = char.topColor || '#922B21';
    document.getElementById('bottom-color').value = char.bottomColor || '#212F3D';
    document.getElementById('top-pattern-input').value = char.topPattern || '';
    document.getElementById('bottom-pattern-input').value = char.bottomPattern || '';

    // Update UI
    previewImage.src = char.imageUrl;
    previewImage.style.display = 'block';
    promptText.textContent = char.prompt;
    essenceContainer.style.display = 'block'; 
    placeholderText.style.display = 'none';
    spinnerContainer.style.display = 'none';
    createButton.textContent = 'Update Hero';
    createButton.dataset.id = char.id;
    createButton.disabled = false;

    // Show and configure the "Enter Aetheron" button
    const playAsButton = document.getElementById('play-as-character-btn');
    playAsButton.disabled = false;
    playAsButton.onclick = async () => await initGame(char);
}

async function generateCharacterImage(data, existingCharacter) {
    const { race, class: charClass, gender, hairColor, eyeColor, skinColor, topColor, bottomColor, topPattern, bottomPattern } = data;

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
    
    if (existingCharacter && existingCharacter.imageUrl) {
        const imageDescriptionCompletion = await websim.chat.completions.create({
            messages: [{
                role: "user",
                content: [
                    { type: "text", text: `Describe the character in this image in a single sentence, focusing on their visual style, pose, and overall composition. Do not mention gender, race, class, or colors. This description will be used to generate a similar image.` },
                    { type: "image_url", image_url: { url: existingCharacter.imageUrl } }
                ]
            }]
        });
        baseDescription = imageDescriptionCompletion.content;
    }
    
    let prompt = `${baseDescription} The character is a ${gender} ${race} ${charClass} with ${colorNames.hairColor} (${hairColor}) hair, ${colorNames.eyeColor} (${eyeColor}) eyes, and ${colorNames.skinColor} (${skinColor}) skin. `;
    prompt += `They are wearing a ${colorNames.topColor} (${topColor}) top`;
    if (topPattern) prompt += ` with ${topPattern}`;
    prompt += `, and ${colorNames.bottomColor} (${bottomColor}) bottoms`;
    if (bottomPattern) prompt += ` with ${bottomPattern}`;
    prompt += `. Transparent background.`;
    
    const imageGenResult = await websim.imageGen({ prompt: prompt, transparent: true, aspect_ratio: "1:1" });
    const response = await fetch(imageGenResult.url);
    const blob = await response.blob();
    const file = new File([blob], "character_sprite.png", { type: "image/png" });
    const url = await websim.upload(file);

    return { prompt, url };
}

function setupCharacterCreation() {
    const form = document.getElementById('character-creation-form');
    form.addEventListener('submit', (e) => e.preventDefault());

    const createButton = document.getElementById('create-character-btn');
    const previewImage = document.getElementById('preview-image');
    const promptText = document.getElementById('prompt-text');
    const essenceContainer = document.getElementById('essence-container');
    const placeholderText = document.querySelector('#character-preview .placeholder-text');
    const spinnerContainer = document.querySelector('#character-preview .spinner-container');
    const playAsButton = document.getElementById('play-as-character-btn');
    const genderSelect = document.getElementById('gender-select');
    const customGenderContainer = document.getElementById('gender-custom-container');
    const customGenderInput = document.getElementById('gender-custom-input');
    const createNewHeroBtn = document.getElementById('create-new-hero-btn');
    const voiceSelect = document.getElementById('voice-select');
    const previewVoiceBtn = document.getElementById('preview-voice-btn');

    createNewHeroBtn.addEventListener('click', resetCreationForm);

    genderSelect.addEventListener('change', () => {
        if (genderSelect.value === 'Custom') customGenderContainer.style.display = 'block';
        else customGenderContainer.style.display = 'none';
    });
    
    previewVoiceBtn.addEventListener('click', () => {
        const selectedVoice = voiceSelect.value;
        previewVoiceBtn.disabled = true;
        previewVoice(selectedVoice).finally(() => {
            previewVoiceBtn.disabled = false;
        });
    });

    const creationInputs = document.querySelectorAll(
        '#character-name-input, #race-select, #class-select, #gender-select, #gender-custom-input, #hair-color, #eye-color, #skin-color, #top-color, #bottom-color, #top-pattern-input, #bottom-pattern-input, #voice-select'
    );
    const appearanceInputs = new Set([
        'gender-select', 'gender-custom-input', 'hair-color', 'eye-color', 
        'skin-color', 'top-color', 'bottom-color', 'top-pattern-input', 'bottom-pattern-input'
    ]);

    creationInputs.forEach(input => {
        const eventType = (input.tagName === 'INPUT' && input.type !== 'color') ? 'input' : 'change';
        input.addEventListener(eventType, () => {
            characterGenerated = false;
            playAsButton.disabled = true;
            playAsButton.onclick = null;

            if (selectedCharacter && appearanceInputs.has(input.id)) {
                needsImageRegeneration = true;
            }
        });
    });

    createButton.addEventListener('click', async () => {
        if (characterGenerated && characterUrl && createButton.textContent === 'Enter Aetheron') {
            const characterData = {
                 ...selectedCharacter, // contains id, imageUrl etc.
                 name: document.getElementById('character-name-input').value.trim()
            };
            await initGame(characterData);
            return;
        }

        const nameInput = document.getElementById('character-name-input');
        if (!nameInput.value.trim()) {
            alert("Please give your hero a name.");
            nameInput.focus();
            return;
        }

        spinnerContainer.style.display = 'flex';
        placeholderText.style.display = 'none';
        previewImage.style.display = 'none';
        essenceContainer.style.display = 'none';
        createButton.disabled = true;
        createButton.textContent = 'FORGING...';

        const data = {
            name: nameInput.value.trim(),
            race: document.getElementById('race-select').value,
            class: document.getElementById('class-select').value,
            gender: genderSelect.value === 'Custom' ? customGenderInput.value.trim() || 'Unspecified' : genderSelect.value,
            hairColor: document.getElementById('hair-color').value,
            eyeColor: document.getElementById('eye-color').value,
            skinColor: document.getElementById('skin-color').value,
            topColor: document.getElementById('top-color').value,
            bottomColor: document.getElementById('bottom-color').value,
            topPattern: document.getElementById('top-pattern-input').value.trim(),
            bottomPattern: document.getElementById('bottom-pattern-input').value.trim(),
            voiceUrl: voiceSelect.value,
        };

        try {
            const isUpdate = !!createButton.dataset.id;
            let finalPrompt, newImageUrl;

            if (!isUpdate || (isUpdate && needsImageRegeneration)) {
                const result = await generateCharacterImage(data, isUpdate ? selectedCharacter : null);
                finalPrompt = result.prompt;
                newImageUrl = result.url;
            } else {
                finalPrompt = selectedCharacter.prompt;
                newImageUrl = selectedCharacter.imageUrl;
            }
            characterUrl = newImageUrl;
            const finalCharacterData = { ...data, prompt: finalPrompt, imageUrl: characterUrl };
            let savedCharacter;

            if (isUpdate) {
                await room.collection('character_v1').update(createButton.dataset.id, finalCharacterData);
                savedCharacter = { ...finalCharacterData, id: createButton.dataset.id };
            } else {
                const newRecord = await room.collection('character_v1').create(finalCharacterData);
                savedCharacter = { ...newRecord, ...finalCharacterData };
            }

            previewImage.src = characterUrl;
            previewImage.style.display = 'block';
            promptText.textContent = finalPrompt;
            essenceContainer.style.display = 'block';
            spinnerContainer.style.display = 'none';
            createButton.disabled = false;
            createButton.textContent = 'Update Hero';
            characterGenerated = true;
            needsImageRegeneration = false;
            selectedCharacter = savedCharacter;
            
            playAsButton.disabled = false;
            playAsButton.onclick = async () => await initGame(savedCharacter);
            
            document.getElementById('race-select').disabled = true;
            document.getElementById('class-select').disabled = true;
            document.getElementById('voice-select').disabled = true;
        } catch (error) {
            console.error('Character generation/update failed:', error);
            spinnerContainer.style.display = 'none';
            placeholderText.textContent = 'Action failed. Please try again.';
            placeholderText.style.display = 'block';
            createButton.disabled = false;
            createButton.textContent = selectedCharacter ? 'Update Hero' : 'Forge Your Legacy';
            characterGenerated = false;
            characterUrl = null;
            if (selectedCharacter) {
                 document.getElementById('race-select').disabled = true;
                 document.getElementById('class-select').disabled = true;
                 document.getElementById('voice-select').disabled = true;
            }
        }
    });
}

export async function initCharacterCreator() {
    setupCharacterCreation();
    const currentUser = await window.websim.getCurrentUser();
    if (currentUser) {
        room.collection('character_v1').filter({ username: currentUser.username }).subscribe(renderExistingCharacters);
    }
}