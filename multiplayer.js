import * as THREE from 'three';
import { showChatBubble } from './chat-bubble.js';

const room = new WebsimSocket();
export const players = {}; // stores other players' sprites, indexed by clientId
const playerSize = 2;
const textureLoader = new THREE.TextureLoader();
let sceneRef;
let speakingIndicators = {}; // Track speaking indicators for each player

function handlePresenceUpdate() {
    const currentPresence = room.presence;
    const myId = room.clientId;

    // Add or update other players
    for (const clientId in currentPresence) {
        if (clientId === myId) continue;
        const playerData = currentPresence[clientId];
        if (!playerData.spriteUrl || playerData.x === undefined) continue;

        if (players[clientId]) {
            players[clientId].sprite.position.set(playerData.x, playerData.y, playerData.z);
        } else {
            console.log(`Player ${clientId} joining`);
            const playerTexture = textureLoader.load(playerData.spriteUrl);
            const playerMaterial = new THREE.SpriteMaterial({ map: playerTexture, transparent: true });
            const newPlayerSprite = new THREE.Sprite(playerMaterial);
            newPlayerSprite.scale.set(playerSize, playerSize, playerSize);
            newPlayerSprite.position.set(playerData.x, playerData.y, playerData.z);
            sceneRef.add(newPlayerSprite);
            players[clientId] = { sprite: newPlayerSprite };
        }
    }

    // Remove players who have left
    for (const clientId in players) {
        if (!currentPresence[clientId]) {
            console.log(`Player ${clientId} leaving`);
            if (players[clientId].sprite.material.map) {
                players[clientId].sprite.material.map.dispose();
            }
            players[clientId].sprite.material.dispose();
            if (players[clientId].sprite.chatBubble) {
                sceneRef.remove(players[clientId].sprite.chatBubble);
                if (players[clientId].sprite.chatBubble.material.map) {
                    players[clientId].sprite.chatBubble.material.map.dispose();
                }
                players[clientId].sprite.chatBubble.material.dispose();
            }
            sceneRef.remove(players[clientId].sprite);
            delete players[clientId];
        }
    }
}

function handleChatMessage(event) {
    if (event.data.type === 'chat') {
        const { clientId, text } = event.data;
        showChatBubble(clientId, text, sceneRef);
    } else if (event.data.type === 'voice_chat') {
        const { clientId, text } = event.data;
        showChatBubble(clientId, text, sceneRef);
    }
}

function createSpeakingIndicator() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext('2d');
    
    // Create pulsing speaking icon
    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    const radius = 20;
    
    context.fillStyle = 'rgba(200, 155, 60, 0.8)';
    context.beginPath();
    context.arc(centerX, centerY, radius, 0, 2 * Math.PI);
    context.fill();
    
    context.fillStyle = 'white';
    context.font = 'bold 24px Arial';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('🎤', centerX, centerY);
    
    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(1, 1, 1);
    
    return sprite;
}

function showSpeakingIndicator(clientId) {
    let targetObject;
    if (clientId === room.clientId) {
        targetObject = sceneRef.getObjectByProperty('isPlayer', true);
    } else if (players[clientId]) {
        targetObject = players[clientId].sprite;
    }
    
    if (!targetObject) return;
    
    if (speakingIndicators[clientId]) {
        sceneRef.remove(speakingIndicators[clientId]);
        speakingIndicators[clientId].material.map.dispose();
        speakingIndicators[clientId].material.dispose();
    }
    
    const indicator = createSpeakingIndicator();
    indicator.position.copy(targetObject.position);
    indicator.position.y += playerSize * 2;
    
    speakingIndicators[clientId] = indicator;
    sceneRef.add(indicator);
}

function hideSpeakingIndicator(clientId) {
    if (speakingIndicators[clientId]) {
        sceneRef.remove(speakingIndicators[clientId]);
        speakingIndicators[clientId].material.map.dispose();
        speakingIndicators[clientId].material.dispose();
        delete speakingIndicators[clientId];
    }
}

export function updateSpeakingIndicators() {
    const now = Date.now();
    
    // Update positions and animate speaking indicators
    for (const clientId in speakingIndicators) {
        let targetObject;
        if (clientId === room.clientId) {
            targetObject = sceneRef.getObjectByProperty('isPlayer', true);
        } else if (players[clientId]) {
            targetObject = players[clientId].sprite;
        }
        
        if (targetObject && speakingIndicators[clientId]) {
            speakingIndicators[clientId].position.copy(targetObject.position);
            speakingIndicators[clientId].position.y += playerSize * 2;
            
            // Add pulsing animation
            const pulse = Math.sin(now * 0.01) * 0.2 + 1;
            speakingIndicators[clientId].scale.setScalar(pulse);
        }
    }
}

export async function initializeMultiplayer(characterData, player, scene) {
    sceneRef = scene;

    await room.initialize();

    // Handle incoming messages
    const originalOnMessage = room.onmessage;
    room.onmessage = (event) => {
        if (typeof originalOnMessage === 'function') {
            originalOnMessage(event);
        }
        handleChatMessage(event);
    };

    // Listen for voice chat playing events
    window.addEventListener('voiceChatPlaying', (event) => {
        const { clientId, playing } = event.detail;
        if (playing) {
            showSpeakingIndicator(clientId);
        } else {
            hideSpeakingIndicator(clientId);
        }
    });

    // Set initial presence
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

    // Process any players already in the room
    handlePresenceUpdate();
}