import * as THREE from 'three';
import { showChatBubble } from './chat-bubble.js';

const room = new WebsimSocket();
export const players = {}; // stores other players' sprites, indexed by clientId
const playerSize = 2;
const textureLoader = new THREE.TextureLoader();
let sceneRef;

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