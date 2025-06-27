const room = new WebsimSocket();

function setupChat() {
    const chatForm = document.getElementById('chat-form');
    const chatInput = document.getElementById('chat-input');
    const chatMessagesContainer = document.getElementById('chat-messages');
    const chatWrapper = document.getElementById('chat-wrapper');
    const chatWindow = document.getElementById('chat-window');
    const chatToggleButton = document.getElementById('chat-toggle-button');
    const chatCollapseButton = document.getElementById('chat-collapse-button');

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
            chatInput.blur(); // Unfocus after sending
        }
    });

    // Handle incoming chat messages for the UI
    room.onmessage = (event) => {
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

export function initChatUI() {
    setupChat();
}