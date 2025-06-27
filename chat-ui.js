import { playTTS } from './audio.js';

const room = new WebsimSocket();

let autoPlayEnabled = false;
let autoPlayQueue = [];
let isAutoPlaying = false;

function setupChat() {
    const chatForm = document.getElementById('chat-form');
    const chatInput = document.getElementById('chat-input');
    const chatMessagesContainer = document.getElementById('chat-messages');
    const chatWrapper = document.getElementById('chat-wrapper');
    const chatWindow = document.getElementById('chat-window');
    const chatToggleButton = document.getElementById('chat-toggle-button');
    const voiceMessageBtn = document.getElementById('voice-message-btn');

    // Create auto-play toggle button
    const autoPlayToggle = document.createElement('button');
    autoPlayToggle.className = 'auto-play-toggle';
    autoPlayToggle.title = 'Auto-play messages';
    autoPlayToggle.textContent = 'Auto-play';
    autoPlayToggle.addEventListener('click', () => {
        autoPlayEnabled = !autoPlayEnabled;
        autoPlayToggle.classList.toggle('active', autoPlayEnabled);
        autoPlayToggle.title = autoPlayEnabled ? 'Auto-play enabled' : 'Auto-play disabled';
    });

    // Create chat collapse button
    const chatCollapseButton = document.createElement('button');
    chatCollapseButton.className = 'chat-control-button';
    chatCollapseButton.id = 'chat-collapse-button';
    chatCollapseButton.title = 'Hide Chat History';
    chatCollapseButton.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 15l-6-6-6 6"/></svg>`;

    // Add controls container to header
    const chatHeader = document.getElementById('chat-header');
    const headerControls = document.createElement('div');
    headerControls.className = 'chat-header-controls';
    headerControls.appendChild(autoPlayToggle);
    headerControls.appendChild(chatCollapseButton);
    chatHeader.appendChild(headerControls);

    // Toggle the entire chat window visibility
    chatToggleButton.addEventListener('click', () => {
        const isCollapsed = chatWrapper.classList.toggle('collapsed');
        
        // Update icon based on state
        if (isCollapsed) {
            chatToggleButton.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>`;
            chatToggleButton.title = 'Show Chat';
        } else {
            chatToggleButton.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;
            chatToggleButton.title = 'Hide Chat';
        }
    });

    // Collapse/expand the chat message history
    chatCollapseButton.addEventListener('click', () => {
        const isVisible = chatWindow.classList.toggle('messages-visible');
        chatCollapseButton.classList.toggle('messages-visible', isVisible);

        // Update icon and title based on state
        if (isVisible) {
            chatCollapseButton.title = 'Hide Chat History';
        } else {
            chatCollapseButton.title = 'Show Chat History';
        }
    });

    // Voice message button handler
    voiceMessageBtn.addEventListener('click', async () => {
        const message = chatInput.value.trim();
        if (!message) {
            alert('Please type a message first');
            return;
        }

        const myPresence = room.presence[room.clientId];
        const voiceUrl = myPresence?.voiceUrl;
        
        if (!voiceUrl || voiceUrl === 'none') {
            alert('No voice selected for your character');
            return;
        }

        voiceMessageBtn.disabled = true;
        voiceMessageBtn.classList.add('generating');
        
        try {
            // Generate TTS audio
            const result = await websim.textToSpeech({
                text: message,
                voice_sample: await getUploadedVoiceUrl(voiceUrl)
            });

            // Send audio message
            room.send({
                type: 'voice_chat',
                text: message,
                audioUrl: result.url,
                voiceUrl: voiceUrl
            });
            
            chatInput.value = '';
            chatInput.blur();
        } catch (error) {
            console.error('Failed to generate voice message:', error);
            alert('Failed to generate voice message');
        } finally {
            voiceMessageBtn.disabled = false;
            voiceMessageBtn.classList.remove('generating');
        }
    });

    chatForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const message = chatInput.value.trim();
        if (message) {
            const myPresence = room.presence[room.clientId];
            // Broadcast the chat message
            room.send({
                type: 'chat',
                text: message,
                voiceUrl: myPresence?.voiceUrl || 'none'
            });
            chatInput.value = '';
            chatInput.blur(); // Unfocus after sending
        }
    });

    // Handle incoming chat messages for the UI
    const originalOnMessage = room.onmessage;
    room.onmessage = (event) => {
         if (typeof originalOnMessage === 'function') {
            originalOnMessage(event);
        }

        if (event.data.type === 'chat') {
            const { username, text, voiceUrl, clientId } = event.data;
            const messageElement = document.createElement('div');
            messageElement.classList.add('chat-message');

            const messageContent = document.createElement('div');
            messageContent.classList.add('chat-message-content');
            
            const usernameSpan = document.createElement('span');
            usernameSpan.classList.add('username');
            usernameSpan.textContent = `${username}: `;
            
            const textNode = document.createTextNode(text);

            messageContent.appendChild(usernameSpan);
            messageContent.appendChild(textNode);
            messageElement.appendChild(messageContent);
            
            if (voiceUrl && voiceUrl !== 'none') {
                const ttsButton = document.createElement('button');
                ttsButton.className = 'tts-button icon-button';
                ttsButton.title = 'Read Aloud';
                ttsButton.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>`;
                ttsButton.onclick = () => {
                    ttsButton.disabled = true;
                    playTTS(text, voiceUrl).finally(() => {
                         ttsButton.disabled = false;
                    });
                };
                messageElement.appendChild(ttsButton);

                // Add to auto-play queue if enabled and not from current user
                if (autoPlayEnabled && clientId !== room.clientId) {
                    if (voiceUrl && voiceUrl !== 'none') {
                        // Has voice URL - generate TTS and add to queue
                        addToAutoPlayQueue(text, voiceUrl);
                    } else {
                        // No voice URL but auto-play is on - could use default voice or skip
                        console.log('Auto-play enabled but no voice URL for message from', username);
                    }
                }
            }
            
            chatMessagesContainer.prepend(messageElement);

            // Trim old messages to prevent performance issues
            if (chatMessagesContainer.children.length > 100) {
                chatMessagesContainer.removeChild(chatMessagesContainer.lastChild);
            }
        } else if (event.data.type === 'voice_chat') {
            const { username, text, audioUrl, clientId } = event.data;
            const messageElement = document.createElement('div');
            messageElement.classList.add('chat-message', 'voice-message');

            const messageContent = document.createElement('div');
            messageContent.classList.add('chat-message-content');
            
            const usernameSpan = document.createElement('span');
            usernameSpan.classList.add('username');
            usernameSpan.textContent = `${username}: `;
            
            const textNode = document.createTextNode(text);
            
            const voiceIndicator = document.createElement('span');
            voiceIndicator.classList.add('voice-message-indicator');
            voiceIndicator.textContent = '🎤';

            messageContent.appendChild(usernameSpan);
            messageContent.appendChild(textNode);
            messageContent.appendChild(voiceIndicator);
            messageElement.appendChild(messageContent);
            
            const playButton = document.createElement('button');
            playButton.className = 'tts-button icon-button';
            playButton.title = 'Play Voice Message';
            playButton.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>`;
            playButton.onclick = () => {
                playButton.disabled = true;
                playVoiceMessage(audioUrl, clientId).finally(() => {
                    playButton.disabled = false;
                });
            };
            messageElement.appendChild(playButton);

            // Add to auto-play queue if enabled and not from current user
            if (autoPlayEnabled && clientId !== room.clientId) {
                addToAutoPlayQueue(null, null, audioUrl, clientId);
            }
            
            chatMessagesContainer.prepend(messageElement);

            // Trim old messages to prevent performance issues
            if (chatMessagesContainer.children.length > 100) {
                chatMessagesContainer.removeChild(chatMessagesContainer.lastChild);
            }
        }
    };
    
    // Set initial state to collapsed and update button to match
    chatWrapper.classList.add('collapsed');
    chatToggleButton.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>`;
    chatToggleButton.title = 'Show Chat';

    // Set initial state for message visibility
    chatWindow.classList.add('messages-visible');
    chatCollapseButton.classList.add('messages-visible');
    chatCollapseButton.title = 'Hide Chat History';
}

function addToAutoPlayQueue(text, voiceUrl, audioUrl = null, clientId = null) {
    autoPlayQueue.push({ text, voiceUrl, audioUrl, clientId });
    processAutoPlayQueue();
}

function processAutoPlayQueue() {
    if (isAutoPlaying || autoPlayQueue.length === 0 || !autoPlayEnabled) {
        return;
    }

    const nextItem = autoPlayQueue.shift();
    isAutoPlaying = true;

    if (nextItem.audioUrl) {
        // Play pre-generated voice message
        playVoiceMessage(nextItem.audioUrl, nextItem.clientId).finally(() => {
            isAutoPlaying = false;
            setTimeout(() => processAutoPlayQueue(), 500); // Brief delay between messages
        });
    } else if (nextItem.text && nextItem.voiceUrl && nextItem.voiceUrl !== 'none') {
        // Generate TTS and play for text message
        console.log('Auto-playing TTS for:', nextItem.text.substring(0, 50) + '...');
        playTTS(nextItem.text, nextItem.voiceUrl).finally(() => {
            isAutoPlaying = false;
            setTimeout(() => processAutoPlayQueue(), 500); // Brief delay between messages
        });
    } else {
        // Invalid item or missing required data - skip and continue
        console.log('Skipping auto-play item - missing data:', nextItem);
        isAutoPlaying = false;
        processAutoPlayQueue();
    }
}

// Helper function to get uploaded voice URL (similar to audio.js)
async function getUploadedVoiceUrl(localPath) {
    try {
        const response = await fetch(localPath);
        const blob = await response.blob();
        const file = new File([blob], localPath.split('/').pop(), { type: blob.type });
        return await window.websim.upload(file);
    } catch (error) {
        console.error(`Failed to upload voice sample from ${localPath}:`, error);
        throw error;
    }
}

// Play voice message and show speaking indicator
async function playVoiceMessage(audioUrl, clientId) {
    // Show speaking indicator
    const event = new CustomEvent('voiceChatPlaying', { 
        detail: { clientId, playing: true } 
    });
    window.dispatchEvent(event);
    
    try {
        const audio = new Audio(audioUrl);
        audio.volume = 0.4;
        
        await new Promise((resolve, reject) => {
            audio.onended = resolve;
            audio.onerror = reject;
            audio.play();
        });
    } catch (error) {
        console.error('Failed to play voice message:', error);
    } finally {
        // Hide speaking indicator
        const event = new CustomEvent('voiceChatPlaying', { 
            detail: { clientId, playing: false } 
        });
        window.dispatchEvent(event);
    }
}

export function initChatUI() {
    setupChat();
}