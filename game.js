import * as THREE from 'three';
import { stopCreationMusic } from './audio.js';
import { createWorld, onWindowResize as onWorldWindowResize } from './world.js';
import { createPlayerController, updatePlayer } from './player-controller.js';
import { initializeMultiplayer, players } from './multiplayer.js';
import { updateChatBubbles } from './chat-bubble.js';
import { updateSpeakingIndicators } from './multiplayer.js';

// --- Game Variables ---
let scene, camera, renderer, player, controls;
let gameStarted = false;
let chatInputActive = false;

// --- Game Loop ---
function animate() {
    if (!gameStarted) return;
    requestAnimationFrame(animate);
    const deltaTime = 0.016; // a simplified delta time
    
    updatePlayer(deltaTime);
    updateChatBubbles(player, players);
    updateSpeakingIndicators();
    
    renderer.render(scene, camera);
}

// --- Window Resize ---
function onWindowResize() {
    if (!camera || !renderer) return;
    onWorldWindowResize(camera, renderer);
}

// --- Initialization ---
export async function initGame(characterData) {
    document.body.classList.add('game-active');
    stopCreationMusic();
    
    document.getElementById('character-creation-screen').style.display = 'none';
    const gameContainer = document.getElementById('game-container');
    gameContainer.style.display = 'block';

    // Create World and Player
    const world = createWorld(gameContainer);
    scene = world.scene;
    camera = world.camera;
    renderer = world.renderer;
    
    controls = createPlayerController(characterData, camera, world.ground);
    player = controls.player;
    scene.add(player);

    // Show loading screen while assets load
    const loaderElement = document.getElementById('loader');
    loaderElement.style.display = 'flex';
    
    await initializeMultiplayer(characterData, player, scene);

    // Hide loader and show UI once everything is ready
    loaderElement.style.display = 'none';
    const uiOverlay = document.getElementById('ui-overlay');
    uiOverlay.style.display = 'block';
    
    console.log('Assets loaded, starting game.');
    gameStarted = true;
    animate();

    // Event Listeners
    window.addEventListener('resize', onWindowResize, false);
    
    const chatInput = document.getElementById('chat-input');
    chatInput.addEventListener('focus', () => controls.setChatFocus(true));
    chatInput.addEventListener('blur', () => controls.setChatFocus(false));
}