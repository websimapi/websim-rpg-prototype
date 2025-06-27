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

async function playAudioFromUrl(url) {
    // Stop any currently playing TTS audio
    if (ttsSourceNode) {
        try {
            ttsSourceNode.stop();
            ttsSourceNode.disconnect();
        } catch(e) { /* best effort */ }
        ttsSourceNode = null;
    }

    try {
        // Use HTML5 Audio directly instead of Web Audio API to avoid CORS issues
        const audio = new Audio(url);
        audio.volume = 0.4;
        
        // Store reference to stop it later if needed
        ttsSourceNode = audio;
        
        audio.onended = () => {
            ttsSourceNode = null;
        };
        
        audio.onerror = () => {
            console.error("Error playing audio");
            ttsSourceNode = null;
        };
        
        await audio.play();
    } catch (error) {
        console.error("Failed to play audio from URL:", error);
    }
}

export async function previewVoice(voiceUrl, text) {
    if (!voiceUrl || voiceUrl === 'none' || !text) {
        console.log("No voice or text provided for preview.");
        return;
    }
    
    try {
        const uploadedUrl = await getUploadedVoiceUrl(voiceUrl);
        const result = await websim.textToSpeech({
            text: text,
            voice_sample: uploadedUrl,
        });
        console.log("Voice Preview Generated URL:", result.url); // Console log the preview TTS URL
        await playAudioFromUrl(result.url);
    } catch (error) {
        console.error("TTS preview generation failed:", error);
        alert("Sorry, we couldn't generate a voice preview for that selection.");
    }
}

export async function playTTS(text, voiceUrl) {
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
        console.log("TTS Generated URL:", result.url); // Console log the final TTS URL
        await playAudioFromUrl(result.url);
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

// Voice sample generation during loading
const voiceDefinitions = [
    { path: '/voice-male-deep.mp3', name: 'Deep Male', text: 'My voice is the echo of the ancient mountains.' },
    { path: '/voice-male-young.mp3', name: 'Young Male', text: 'Hear me, for my words carry the speed of the wind!' },
    { path: '/voice-male-old.mp3', name: 'Old Male', text: 'Listen closely... wisdom is carried on the breath of ages.' },
    { path: '/voice-female-strong.mp3', name: 'Strong Female', text: 'I speak with the fury of the untamed wilds!' },
    { path: '/voice-female-soft.mp3', name: 'Soft Female', text: 'Let my words be a soothing balm for your spirit.' },
    { path: '/voice-female-mystic.mp3', name: 'Mystic Female', text: 'The threads of fate whisper their secrets to me.' }
];

export async function generateAllVoiceSamples() {
    console.log("=== GENERATING ALL VOICE SAMPLES ===");
    
    for (const voiceDef of voiceDefinitions) {
        try {
            console.log(`Generating sample for ${voiceDef.name}...`);
            
            // Upload the voice file first
            const uploadedUrl = await getUploadedVoiceUrl(voiceDef.path);
            console.log(`${voiceDef.name} uploaded URL:`, uploadedUrl);
            
            // Generate a TTS sample with the voice
            const result = await websim.textToSpeech({
                text: voiceDef.text,
                voice_sample: uploadedUrl,
            });
            
            console.log(`${voiceDef.name} TTS Generated URL:`, result.url);
            console.log(`---`);
            
        } catch (error) {
            console.error(`Failed to generate sample for ${voiceDef.name}:`, error);
        }
    }
    
    console.log("=== VOICE SAMPLE GENERATION COMPLETE ===");
}