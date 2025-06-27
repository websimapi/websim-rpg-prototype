import * as THREE from 'three';
import { players } from './game.js'; // Corrected import

const room = new WebsimSocket();
const playerSize = 2;

function createChatBubbleSprite(text) {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    
    const fontSize = 24;
    const fontFamily = 'Arial';
    const padding = 20;
    const maxWidth = 300;
    const lineHeight = fontSize * 1.2;
    const maxLines = 3;
    const borderRadius = 15;
    const bubbleHeightInWorldUnits = 1.5;

    context.font = `bold ${fontSize}px ${fontFamily}`;

    const words = text.split(' ');
    let lines = [];
    let currentLine = '';
    for (let i = 0; i < words.length; i++) {
        let testLine = i === words.length - 1 ? currentLine + words[i] : currentLine + words[i] + ' ';
        const metrics = context.measureText(testLine);
        if (metrics.width > maxWidth && currentLine.length > 0) {
            lines.push(currentLine.trim());
            currentLine = words[i] + ' ';
        } else {
            currentLine = testLine;
        }
    }
    lines.push(currentLine.trim());

    if (lines.length > maxLines) {
        lines = lines.slice(0, maxLines);
        lines[maxLines - 1] = lines[maxLines - 1].slice(0, -3) + '...';
    }

    let actualWidth = 0;
    lines.forEach(line => {
        actualWidth = Math.max(actualWidth, context.measureText(line).width);
    });
    
    canvas.width = actualWidth + padding * 2;
    canvas.height = (lines.length * lineHeight) - (lineHeight - fontSize) + padding * 2;

    context.fillStyle = 'rgba(0, 0, 0, 0.7)';
    context.strokeStyle = 'white';
    context.lineWidth = 2;
    context.roundRect(0, 0, canvas.width, canvas.height, borderRadius);
    context.fill();
    context.stroke();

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
    sprite.scale.set((canvas.width / canvas.height) * bubbleHeightInWorldUnits, bubbleHeightInWorldUnits, 1);
    
    return sprite;
}

export function showChatBubble(clientId, text, scene) {
    let targetObject;
    if (clientId === room.clientId) {
        targetObject = scene.getObjectByProperty('isPlayer', true); 
    } else if (players[clientId]) {
        targetObject = players[clientId].sprite;
    }
    
    if (!targetObject) return;

    if (targetObject.chatBubble) {
        scene.remove(targetObject.chatBubble);
        targetObject.chatBubble.material.map.dispose();
        targetObject.chatBubble.material.dispose();
    }

    const chatBubble = createChatBubbleSprite(text);
    targetObject.chatBubble = chatBubble;
    targetObject.chatBubble.createdAt = Date.now();
    scene.add(chatBubble);
}

export function updateChatBubbles(localPlayer, remotePlayers) {
    const allPlayers = { ...Object.values(remotePlayers).map(p => p.sprite), [room.clientId]: localPlayer };
    const now = Date.now();
    const bubbleDuration = 7000;
    const fadeDuration = 1000;

    for (const clientId in allPlayers) {
        const playerSprite = allPlayers[clientId];
        if (playerSprite && playerSprite.chatBubble) {
            const scene = playerSprite.parent;
            if (!scene) continue;

            playerSprite.chatBubble.position.copy(playerSprite.position);
            playerSprite.chatBubble.position.y += playerSize * 1.5;

            const elapsedTime = now - playerSprite.chatBubble.createdAt;
            if (elapsedTime > bubbleDuration) {
                scene.remove(playerSprite.chatBubble);
                if (playerSprite.chatBubble.material.map) playerSprite.chatBubble.material.map.dispose();
                playerSprite.chatBubble.material.dispose();
                playerSprite.chatBubble = null;
            } else if (elapsedTime > bubbleDuration - fadeDuration) {
                playerSprite.chatBubble.material.opacity = Math.max(0, (bubbleDuration - elapsedTime) / fadeDuration);
            }
        }
    }
}