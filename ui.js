import { startCreationMusic, initHeaderMusicToggle, generateAllVoiceSamples } from './audio.js';
import { initCharacterCreator } from './character-creator.js';
import { initChatUI } from './chat-ui.js';

// --- Module-level state for UI ---

function setupTitleScreen() {
    const playButton = document.getElementById('play-button');
    const titleScreen = document.getElementById('title-screen');
    const creationScreen = document.getElementById('character-creation-screen');

    playButton.addEventListener('click', async () => {
        titleScreen.style.display = 'none';
        creationScreen.style.display = 'flex';
        document.querySelector('header').style.display = 'block'; 

        // Initialize the character creator which will fetch characters
        initCharacterCreator();

        // Remove voice sample generation since we're using pre-generated URLs
        // generateAllVoiceSamples(); - REMOVED

        startCreationMusic();
    }, { once: true });
}

export function initUI() {
    document.querySelector('header').style.display = 'none';
    setupTitleScreen();
    initHeaderMusicToggle();
    initChatUI();
}