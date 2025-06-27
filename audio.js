// --- Creation Screen Audio ---
let creationAudioContext;
let creationAudioBuffer;
let creationAudioSource;
let creationAudioGain;
let creationAudioLoopTimeout;
const creationAudioFadeInTime = 10;
const creationAudioFadeOutTime = 15;
const creationAudioDuration = 95;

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
    
    creationAudioGain.gain.setValueAtTime(0, now);
    creationAudioGain.gain.linearRampToValueAtTime(1, now + creationAudioFadeInTime);
    
    const fadeOutStartTime = now + creationAudioDuration - creationAudioFadeOutTime;
    creationAudioGain.gain.setValueAtTime(1, fadeOutStartTime > now ? fadeOutStartTime : now);
    creationAudioGain.gain.linearRampToValueAtTime(0, now + creationAudioDuration);

    creationAudioSource.start(0);

    clearTimeout(creationAudioLoopTimeout);
    creationAudioLoopTimeout = setTimeout(playCreationAudio, creationAudioDuration * 1000);
}

export function stopCreationMusic() {
    clearTimeout(creationAudioLoopTimeout);
    if (creationAudioSource) {
        creationAudioSource.stop();
        creationAudioSource.disconnect();
        creationAudioSource = null;
    }
     if (creationAudioContext && creationAudioContext.state !== 'closed') {
         creationAudioContext.close().then(() => creationAudioContext = null);
    }
}

export async function startCreationMusic() {
    const audioReady = await setupCreationAudio();
    if (audioReady) {
        playCreationAudio();
    }
}


// --- TTS and Sound Effect Player ---
let ttsAudioContext;
let ttsSourceNode;

const uploadedVoiceUrls = new Map();

async function getUploadedVoiceUrl(localPath) {
    if (uploadedVoiceUrls.has(localPath)) {
        return uploadedVoiceUrls.get(localPath);
    }

    try {
        // Use standard fetch to get the local asset as a blob.
        const response = await fetch(localPath);
        const blob = await response.blob();
        
        const file = new File([blob], localPath.split('/').pop(), { type: blob.type });
        
        // The file needs to be uploaded to get a public URL for the TTS service
        const uploadedUrl = await window.websim.upload(file);
        
        uploadedVoiceUrls.set(localPath, uploadedUrl);
        return uploadedUrl;
    } catch (error) {
        console.error(`Failed to upload voice sample from ${localPath}:`, error);
        throw error;
    }
}

async function playAudioFromUrl(url, clientId) {
    // Stop any currently playing TTS audio
    if (ttsSourceNode) {
        try {
            ttsSourceNode.pause(); // Use pause for HTMLAudioElement
        } catch(e) { /* best effort */ }
        ttsSourceNode = null;
    }

    if (clientId) {
        window.dispatchEvent(new CustomEvent('voiceChatPlaying', { detail: { clientId, playing: true } }));
    }

    try {
        // Use HTML5 Audio directly instead of Web Audio API to avoid CORS issues
        const audio = new Audio(url);
        audio.volume = 0.4;
        
        // Store reference to stop it later if needed
        ttsSourceNode = audio;
        
        await new Promise((resolve, reject) => {
            audio.onended = () => {
                ttsSourceNode = null;
                resolve();
            };
            audio.onerror = (e) => {
                console.error("Error playing audio");
                ttsSourceNode = null;
                reject(e);
            };
            audio.play().catch(reject);
        });
    } catch (error) {
        console.error("Failed to play audio from URL:", error);
    } finally {
        if (clientId) {
            window.dispatchEvent(new CustomEvent('voiceChatPlaying', { detail: { clientId, playing: false } }));
        }
        if (ttsSourceNode && ttsSourceNode.paused) { // Check if it was stopped prematurely
             ttsSourceNode = null;
        }
    }
}

// Pre-generated voice sample URLs for previews
const preGeneratedVoiceSamples = {
    '/voice-male-deep.mp3': 'https://page-audio.websim.com/3f488ec6-fc70-4578-93c8-6ceb4c8adcc0.wav',
    '/voice-male-young.mp3': 'https://page-audio.websim.com/9fc2fb9b-caa8-4b3f-865e-dc7d2e07a4db.wav',
    '/voice-male-old.mp3': 'https://page-audio.websim.com/f60ae904-8d2e-466d-849d-301c931c3e56.wav',
    '/voice-female-strong.mp3': 'https://page-audio.websim.com/9d312728-c3ee-48a0-9729-fa130d199b9d.wav',
    '/voice-female-soft.mp3': 'https://page-audio.websim.com/a63fc815-f153-4290-8227-fe67385df504.wav',
    '/voice-female-mystic.mp3': 'https://page-audio.websim.com/d7037a83-e5e2-452d-bbc0-2ec5c4256b0f.wav'
};

export async function previewVoice(voiceUrl, text) {
    if (!voiceUrl || voiceUrl === 'none' || !text) {
        console.log("No voice or text provided for preview.");
        return;
    }
    
    try {
        // Use pre-generated sample for preview instead of generating new TTS
        const preGeneratedUrl = preGeneratedVoiceSamples[voiceUrl];
        if (preGeneratedUrl) {
            console.log("Voice Preview URL:", preGeneratedUrl);
            await playAudioFromUrl(preGeneratedUrl);
        } else {
            console.log("No pre-generated sample found for:", voiceUrl);
        }
    } catch (error) {
        console.error("Voice preview failed:", error);
        alert("Sorry, we couldn't play the voice preview.");
    }
}

export async function playTTS(text, voiceUrl, clientId) {
    if (!text || !voiceUrl || voiceUrl === 'none') {
        console.log("Cannot play TTS, missing text or voice.");
        return;
    }

    try {
        const uploadedUrl = await getUploadedVoiceUrl(voiceUrl);
        const result = await websim.textToSpeech({
            text: text,
            voice_sample: uploadedUrl,
        });
        console.log("TTS Generated URL:", result.url);
        await playAudioFromUrl(result.url, clientId);
    } catch (error) {
        console.error("TTS generation failed:", error);
        alert("Sorry, we couldn't generate speech for that message.");
    }
}


// --- Header Music Control ---
const musicToggleButton = document.getElementById('music-toggle');
let headerAudioContext;
let headerAudioBuffer;
let headerSourceNode;
let isHeaderPlaying = false;

async function setupHeaderAudio() {
    if (!headerAudioContext) {
        headerAudioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (!headerAudioBuffer) {
        try {
            const response = await fetch('ambient-music.mp3');
            const arrayBuffer = await response.arrayBuffer();
            headerAudioBuffer = await headerAudioContext.decodeAudioData(arrayBuffer);
        } catch (error) {
            console.error("Failed to load or decode audio file:", error);
        }
    }
}

function playHeaderAudio() {
    if (headerAudioContext.state === 'suspended') {
        headerAudioContext.resume();
    }
    headerSourceNode = headerAudioContext.createBufferSource();
    headerSourceNode.buffer = headerAudioBuffer;
    headerSourceNode.loop = true;
    headerSourceNode.connect(headerAudioContext.destination);
    headerSourceNode.start();
    isHeaderPlaying = true;
    musicToggleButton.classList.add('playing');
    musicToggleButton.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="feather feather-volume-x"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>`;
}

function stopHeaderAudio() {
    if (headerSourceNode) {
        headerSourceNode.stop();
        headerSourceNode.disconnect();
        headerSourceNode = null;
    }
    isHeaderPlaying = false;
    musicToggleButton.classList.remove('playing');
    musicToggleButton.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="feather feather-volume-2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>`;
}

export function initHeaderMusicToggle() {
    musicToggleButton.addEventListener('click', async () => {
        if (!headerAudioContext) {
            await setupHeaderAudio();
        }
        
        if (isHeaderPlaying) {
            stopHeaderAudio();
        } else {
            if (headerAudioBuffer) {
                playHeaderAudio();
            }
        }
    });
}