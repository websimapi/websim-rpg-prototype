const room = new WebsimSocket();

function setupChat() {
    const chatForm = document.getElementById('chat-form');
    const chatInput = document.getElementById('chat-input');
    const chatMessagesContainer = document.getElementById('chat-messages');
    const uiOverlay = document.getElementById('ui-overlay');
    const chatToggleButton = document.getElementById('chat-toggle-button');
    const chatExpandMoreButton = document.getElementById('chat-expand-more-button');

    chatToggleButton.addEventListener('click', () => {
        uiOverlay.classList.toggle('expanded');
        // If we are closing the chat, also remove the fully expanded state
        if (!uiOverlay.classList.contains('expanded')) {
            uiOverlay.classList.remove('fully-expanded');
            chatExpandMoreButton.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="feather feather-chevron-up"><polyline points="6 9 12 15 18 9"></polyline></svg>`;
        }

        if (uiOverlay.classList.contains('expanded')) {
             chatToggleButton.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;
        } else {
            chatToggleButton.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>`;
        }
    });

    chatExpandMoreButton.addEventListener('click', () => {
        uiOverlay.classList.toggle('fully-expanded');
        if(uiOverlay.classList.contains('fully-expanded')) {
             chatExpandMoreButton.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="feather feather-chevron-down"><polyline points="6 9 12 15 18 9"></polyline></svg>`;
        } else {
            chatExpandMoreButton.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="feather feather-chevron-up"><polyline points="18 15 12 9 6 15"></polyline></svg>`;
        }
    });

    chatForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const message = chatInput.value.trim();
        if (message) {
            // Broadcast the chat message
            room.send({
                type: 'chat',
                text: message
            });
            chatInput.value = '';
        }
    });

    // Handle incoming chat messages for the UI
    const originalOnMessage = room.onmessage;
    room.onmessage = (event) => {
        // Call original handler if it exists
        if (typeof originalOnMessage === 'function') {
            originalOnMessage(event);
        }

        if (event.data.type === 'chat') {
            const { username, text } = event.data;
            const messageElement = document.createElement('div');
            messageElement.classList.add('chat-message');

            const usernameSpan = document.createElement('span');
            usernameSpan.classList.add('username');
            usernameSpan.textContent = `${username}: `;
            
            const textNode = document.createTextNode(text);

            messageElement.appendChild(usernameSpan);
            messageElement.appendChild(textNode);
            
            chatMessagesContainer.prepend(messageElement);

            // Keep scroll at bottom if it was already there
            const isScrolledToBottom = chatMessagesContainer.scrollHeight - chatMessagesContainer.clientHeight <= chatMessagesContainer.scrollTop + 1;
            if (chatMessagesContainer.children.length > 50) {
                chatMessagesContainer.removeChild(chatMessagesContainer.lastChild);
            }
             if(isScrolledToBottom) {
                chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
            }
        }
    };
}

export function initChatUI() {
    setupChat();
}