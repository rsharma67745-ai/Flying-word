import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Play, Upload, Volume2, VolumeX, Instagram, WifiOff } from 'lucide-react';

// --- Constants ---
const GRAVITY = 0.38;
const FLAP_STRENGTH = -6.8;
const GROUND_HEIGHT = 96;

// --- CONFIGURATION ---
const BGM_URL = "https://ia800501.us.archive.org/11/items/MonkeysSpinningMonkeys/Monkeys%20Spinning%20Monkeys.mp3";
const INSTAGRAM_URL = "https://www.instagram.com/raj.310sharma?igsh=OWJxeWs2N2lpbGhs";
const GAME_OVER_SOUND_URL = "https://ia800206.us.archive.org/21/items/FailSoundEffect/Fail%20Sound%20Effect.mp3";

// UPDATED: Louder MP3 Scream Sound
const SCREAM_SOUND_URL = "https://ia802808.us.archive.org/3/items/scream_20220202/scream.mp3";

// UPDATED: New Image URL provided by user (Amazon/IMDb link), wrapped in CORS proxy
const SPECIAL_IMAGE_URL = "https://wsrv.nl/?url=m.media-amazon.com/images/M/MV5BZjA0MDgyYmItNzkzMC00OTM2LThlYzktMWMxZWU3ZGNkNDI3XkEyXkFqcGc@._V1_FMjpg_UX1000_.jpg&w=200&h=200&output=jpg"; 

// --- DIFFICULTY SETTINGS (Made Easier) ---
const INITIAL_PIPE_SPEED = 1.9; 
const INITIAL_PIPE_SPAWN_RATE = 2200; 
const INITIAL_PIPE_GAP = 230; 
const PIPE_WIDTH = 60;

// --- BIOME CONFIGURATION ---
const BIOME_THRESHOLDS = {
  SNOW: 0,
  DESERT: 3000, 
  NIGHT: 6000   
};

const PALETTES = {
  SNOW: {
    skyTop: '#1A4A6B', skyBottom: '#A4E7F0',
    mountain: '#E0F0F5', mountainShadow: '#B0D0E0',
    ground: '#F0F8FF', groundAccent: '#D0E0F0',
    tree: '#1A331A', // Pine
    pipe: '#2C5E2E', pipeHighlight: '#4C8E4E',
    particle: 'rgba(255, 255, 255, 0.8)' // Snow
  },
  DESERT: {
    skyTop: '#E65C00', skyBottom: '#F9D423', // Hot Orange/Yellow
    mountain: '#D4A056', mountainShadow: '#A67C42', // Pyramids/Dunes
    ground: '#EEDC82', groundAccent: '#D4B85E', // Sand
    tree: '#2E8B57', // Cactus Green
    pipe: '#8B4513', pipeHighlight: '#A0522D', // Wooden/Dried pipes
    particle: 'rgba(255, 200, 100, 0.0)' // No particles
  },
  NIGHT: {
    skyTop: '#000000', skyBottom: '#191970', // Black to Midnight Blue
    mountain: '#151525', mountainShadow: '#0a0a15', // Dark Silhouette
    ground: '#101020', groundAccent: '#202040', // Dark ground
    tree: '#050505', // Black trees
    pipe: '#2F4F4F', pipeHighlight: '#556B2F', // Dark Slate
    particle: 'rgba(255, 255, 255, 0.9)' // Stars
  }
};

// --- BILLBOARD CONFIGURATION ---
interface BillboardConfig {
  text: string;
  isSpecial?: boolean; 
}

const SPECIAL_BILLBOARD: BillboardConfig = { 
  text: "GAME MEIN BHI AA GAYI\nKOI AITRAZ TO NAHI\nJOHNNY BHAI AAYA TO NAHI", 
  isSpecial: true 
};

// Interleave the special billboard frequently (Every other board)
const BILLBOARD_CONTENT: BillboardConfig[] = [
  { text: "WELCOME LAVDA" },
  SPECIAL_BILLBOARD,
  { text: "TUMHARI MANZIL\nYAHAN TAK HAI" },
  SPECIAL_BILLBOARD,
  { text: "NAZAR HATI\nDURGHATNA GHATI" },
  SPECIAL_BILLBOARD,
  { text: "AAGE MAUT HAI" },
  SPECIAL_BILLBOARD,
  { text: "GAME OVER SOON" },
  SPECIAL_BILLBOARD
];

// --- Types ---
interface BirdState { x: number; y: number; width: number; height: number; vy: number; }
interface Pipe { x: number; topHeight: number; passed: boolean; gap: number; }
interface Particle { x: number; y: number; r: number; speed: number; opacity: number; }
interface Billboard { x: number; config: BillboardConfig; neonColor?: string; }
type BiomeType = 'SNOW' | 'DESERT' | 'NIGHT';

enum GameState { LOADING, SETUP, MENU, PLAYING, GAME_OVER }

const PixelBird: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number | undefined>(undefined);
  const lastTimeRef = useRef<number>(0);
  const pipeTimerRef = useRef<number>(0);
  const distanceRef = useRef<number>(0);
  
  // Game Logic Refs
  const currentSpeedRef = useRef<number>(INITIAL_PIPE_SPEED);
  const currentSpawnRateRef = useRef<number>(INITIAL_PIPE_SPAWN_RATE);
  const currentGapRef = useRef<number>(INITIAL_PIPE_GAP);
  const currentBiomeRef = useRef<BiomeType>('SNOW');

  // Objects
  const birdRef = useRef<BirdState>({ x: 50, y: 300, width: 60, height: 60, vy: 0 });
  const pipesRef = useRef<Pipe[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const billboardsRef = useRef<Billboard[]>([]);
  
  // Scenery Offsets
  const mountainOffsetRef = useRef<number>(0);
  const treeOffsetRef = useRef<number>(0);
  const groundOffsetRef = useRef<number>(0);
  
  // Billboard Logic
  const nextBillboardDistanceRef = useRef<number>(600);
  const billboardIndexRef = useRef<number>(0);

  const scoreRef = useRef<number>(0);
  const gameStateRef = useRef<GameState>(GameState.LOADING);
  
  // Audio & Images
  const flapSound = useRef<HTMLAudioElement | null>(null);
  const hitSound = useRef<HTMLAudioElement | null>(null);
  const pointSound = useRef<HTMLAudioElement | null>(null);
  const gameOverSound = useRef<HTMLAudioElement | null>(null);
  const screamSound = useRef<HTMLAudioElement | null>(null);
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  
  const birdImageRef = useRef<HTMLImageElement | null>(null);
  const specialImageRef = useRef<HTMLImageElement | null>(null); // New Ref for Special Image

  // React State
  const [uiState, setUiState] = useState<GameState>(GameState.LOADING);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  // Helper
  const loadImage = (src: string) => {
    const img = new Image();
    img.src = src;
    img.onload = () => { birdImageRef.current = img; };
  };

  const loadSpecialImage = () => {
    const img = new Image();
    // Enable Cross-Origin to allow the canvas to use the image
    img.crossOrigin = "Anonymous";
    img.src = SPECIAL_IMAGE_URL; 
    img.onload = () => { 
        console.log("Special image loaded successfully");
        specialImageRef.current = img; 
    };
    img.onerror = (e) => { 
        console.error("Special image failed to load", e); 
    };
  };

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Init Particles
  const initParticles = (width: number, height: number) => {
    particlesRef.current = [];
    for (let i = 0; i < 60; i++) {
      particlesRef.current.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() * 2 + 1,
        speed: Math.random() * 1 + 0.5,
        opacity: Math.random()
      });
    }
  };

  // Init Audio & Load
  useEffect(() => {
    const initAudio = (url: string, vol: number = 0.3) => {
        const a = new Audio(url);
        a.volume = vol;
        a.preload = 'auto';
        if (navigator.onLine) fetch(url).catch(() => {});
        return a;
    };

    flapSound.current = initAudio('https://actions.google.com/sounds/v1/cartoon/wood_plank_flicks.ogg');
    hitSound.current = initAudio('https://actions.google.com/sounds/v1/impacts/crash.ogg');
    pointSound.current = initAudio('https://actions.google.com/sounds/v1/cartoon/clang_and_wobble.ogg');
    gameOverSound.current = initAudio(GAME_OVER_SOUND_URL, 0.6);
    screamSound.current = initAudio(SCREAM_SOUND_URL, 1.0); // Max volume for scream
    
    // Load special image
    loadSpecialImage();

    try {
      const audio = new Audio(BGM_URL);
      audio.loop = true;
      audio.volume = 0.4;
      audio.preload = 'auto';
      if (navigator.onLine) fetch(BGM_URL).catch(() => {});
      bgmRef.current = audio;
    } catch (e) { console.error(e); }
    
    // Loading
    let progress = 0;
    const interval = setInterval(() => {
      progress += 1;
      setLoadingProgress(progress);
      if (progress >= 100) {
        clearInterval(interval);
        const savedScore = localStorage.getItem('pixelBirdHighScore');
        if (savedScore) setHighScore(parseInt(savedScore, 10));
        const savedImage = localStorage.getItem('pixelBirdCharacter');
        if (savedImage) {
          loadImage(savedImage);
          gameStateRef.current = GameState.MENU;
          setUiState(GameState.MENU);
        } else {
          gameStateRef.current = GameState.SETUP;
          setUiState(GameState.SETUP);
        }
      }
    }, 30); 

    if (canvasRef.current) initParticles(canvasRef.current.width, canvasRef.current.height);
    return () => clearInterval(interval);
  }, []);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const maxSize = 450; 
        let width = img.width;
        let height = img.height;
        if (width > height) { if (width > maxSize) { height *= maxSize / width; width = maxSize; } } 
        else { if (height > maxSize) { width *= maxSize / height; height = maxSize; } }
        canvas.width = width;
        canvas.height = height;
        ctx?.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/png');
        try {
          localStorage.setItem('pixelBirdCharacter', dataUrl);
          loadImage(dataUrl);
          gameStateRef.current = GameState.MENU;
          setUiState(GameState.MENU);
        } catch (err) { alert("Image too large. Try a smaller one."); }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const playSound = (type: 'flap' | 'hit' | 'point' | 'gameover' | 'scream') => {
    if (isMuted) return;
    let sound = null;
    switch (type) {
      case 'flap': sound = flapSound.current; break;
      case 'hit': sound = hitSound.current; break;
      case 'point': sound = pointSound.current; break;
      case 'gameover': sound = gameOverSound.current; break;
      case 'scream': sound = screamSound.current; break;
    }
    if (sound) { sound.currentTime = 0; sound.play().catch(() => {}); }
  };

  const toggleMute = () => {
    if (isMuted) {
      setIsMuted(false);
      if (bgmRef.current && gameStateRef.current === GameState.PLAYING) bgmRef.current.play().catch(() => {});
    } else {
      setIsMuted(true);
      if (bgmRef.current) bgmRef.current.pause();
    }
  };

  const updateDifficulty = (currentScore: number) => {
    const level = Math.floor(currentScore / 10);
    const newSpeed = Math.min(2.8, INITIAL_PIPE_SPEED + (level * 0.05));
    const newGap = Math.max(200, INITIAL_PIPE_GAP - (level * 1));
    currentSpeedRef.current = newSpeed;
    currentGapRef.current = newGap;
  };

  const resetGame = () => {
    if (!canvasRef.current) return;
    if (bgmRef.current && !isMuted) bgmRef.current.play().catch(() => {});
    
    const height = canvasRef.current.height;
    const width = canvasRef.current.width;

    birdRef.current = { x: width * 0.2, y: height * 0.4, width: 60, height: 60, vy: 0 };
    pipesRef.current = [];
    billboardsRef.current = [];
    scoreRef.current = 0;
    setScore(0);
    pipeTimerRef.current = 0;
    distanceRef.current = 0;
    currentBiomeRef.current = 'SNOW';
    
    mountainOffsetRef.current = 0;
    treeOffsetRef.current = 0;
    nextBillboardDistanceRef.current = 400;
    billboardIndexRef.current = 0;

    currentSpeedRef.current = INITIAL_PIPE_SPEED;
    currentSpawnRateRef.current = INITIAL_PIPE_SPAWN_RATE;
    currentGapRef.current = INITIAL_PIPE_GAP;

    gameStateRef.current = GameState.PLAYING;
    setUiState(GameState.PLAYING);
    lastTimeRef.current = performance.now();
    playSound('flap');
  };

  const gameOver = () => {
    if (gameStateRef.current === GameState.GAME_OVER) return;
    gameStateRef.current = GameState.GAME_OVER;
    setUiState(GameState.GAME_OVER);
    playSound('hit');
    setTimeout(() => { playSound('gameover'); }, 300);
    if (bgmRef.current) { bgmRef.current.pause(); bgmRef.current.currentTime = 0; }

    if (scoreRef.current > highScore) {
      setHighScore(scoreRef.current);
      localStorage.setItem('pixelBirdHighScore', scoreRef.current.toString());
    }
  };

  const flap = useCallback(() => {
    if (gameStateRef.current === GameState.MENU) {
      resetGame();
    } else if (gameStateRef.current === GameState.PLAYING) {
      birdRef.current.vy = FLAP_STRENGTH;
      playSound('flap');
    }
  }, [highScore, isMuted]); 

  // --- RENDERING HELPERS ---
  const getNeonColor = () => {
    const colors = ['#FF00FF', '#00FFFF', '#FF0000', '#00FF00', '#FFFF00'];
    return colors[Math.floor(Math.random() * colors.length)];
  };

  const update = (time: number) => {
    if (!canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const deltaTime = time - lastTimeRef.current;
    lastTimeRef.current = time;
    const width = canvas.width;
    const height = canvas.height;

    // --- BIOME LOGIC ---
    if (distanceRef.current > BIOME_THRESHOLDS.NIGHT) currentBiomeRef.current = 'NIGHT';
    else if (distanceRef.current > BIOME_THRESHOLDS.DESERT) currentBiomeRef.current = 'DESERT';
    else currentBiomeRef.current = 'SNOW';

    const theme = PALETTES[currentBiomeRef.current];

    // Clear & Sky
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, theme.skyTop);
    gradient.addColorStop(1, theme.skyBottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    // Draw Moon/Sun if Night
    if (currentBiomeRef.current === 'NIGHT') {
       ctx.save();
       ctx.shadowBlur = 20;
       ctx.shadowColor = '#FFFFFF';
       ctx.fillStyle = '#FFFFFF';
       ctx.beginPath();
       ctx.arc(width - 50, 80, 30, 0, Math.PI * 2); // Moon
       ctx.fill();
       ctx.restore();
    } else if (currentBiomeRef.current === 'DESERT') {
       // Sun
       ctx.fillStyle = '#FFD700';
       ctx.beginPath();
       ctx.arc(width - 50, 80, 40, 0, Math.PI * 2);
       ctx.fill();
    }

    if (gameStateRef.current === GameState.PLAYING) {
      // Logic Updates
      distanceRef.current += currentSpeedRef.current;
      mountainOffsetRef.current -= currentSpeedRef.current * 0.15;
      if (mountainOffsetRef.current <= -width) mountainOffsetRef.current += width;
      treeOffsetRef.current -= currentSpeedRef.current * 0.4;
      if (treeOffsetRef.current <= -width) treeOffsetRef.current += width;
      groundOffsetRef.current -= currentSpeedRef.current;
      if (groundOffsetRef.current <= -width) groundOffsetRef.current += width;

      // Billboards
      if (distanceRef.current > nextBillboardDistanceRef.current) {
        const configIndex = billboardIndexRef.current % BILLBOARD_CONTENT.length;
        const config = BILLBOARD_CONTENT[configIndex];
        
        billboardsRef.current.push({
            x: width + 50,
            config: config,
            neonColor: currentBiomeRef.current === 'NIGHT' ? getNeonColor() : undefined
        });

        // Trigger scream sound if it's the special billboard
        if (config.isSpecial) {
            playSound('scream');
        }
        
        billboardIndexRef.current++;
        nextBillboardDistanceRef.current += 1200;
      }
      
      for (let i = billboardsRef.current.length - 1; i >= 0; i--) {
        billboardsRef.current[i].x -= currentSpeedRef.current;
        if (billboardsRef.current[i].x < -400) billboardsRef.current.splice(i, 1);
      }

      // Physics
      birdRef.current.vy += GRAVITY;
      birdRef.current.y += birdRef.current.vy;

      // Pipe Spawn
      pipeTimerRef.current += deltaTime;
      if (pipeTimerRef.current > currentSpawnRateRef.current) {
        pipeTimerRef.current = 0;
        const gap = currentGapRef.current;
        const minTop = 60;
        const maxTop = height - GROUND_HEIGHT - gap - 60;
        const topHeight = Math.floor(Math.random() * (maxTop - minTop + 1)) + minTop;
        pipesRef.current.push({ x: width, topHeight, passed: false, gap: gap });
      }

      // Collision
      for (let i = pipesRef.current.length - 1; i >= 0; i--) {
        const p = pipesRef.current[i];
        p.x -= currentSpeedRef.current;
        if (!p.passed && p.x + PIPE_WIDTH < birdRef.current.x) {
          p.passed = true;
          scoreRef.current += 1;
          setScore(scoreRef.current);
          playSound('point');
          updateDifficulty(scoreRef.current);
        }
        if (p.x + PIPE_WIDTH < 0) pipesRef.current.splice(i, 1);

        const safetyMargin = 14; 
        const hitX = birdRef.current.x + safetyMargin < p.x + PIPE_WIDTH && birdRef.current.x + birdRef.current.width - safetyMargin > p.x;
        const hitTop = birdRef.current.y + safetyMargin < p.topHeight;
        const hitBottom = birdRef.current.y + birdRef.current.height - safetyMargin > p.topHeight + p.gap;
        if (hitX && (hitTop || hitBottom)) gameOver();
      }

      if (birdRef.current.y + birdRef.current.height >= height - GROUND_HEIGHT) {
        birdRef.current.y = height - GROUND_HEIGHT - birdRef.current.height;
        gameOver();
      }
      if (birdRef.current.y < 0) { birdRef.current.y = 0; birdRef.current.vy = 0; }
    }

    // --- DRAWING ---
    drawBackgroundScenery(ctx, width, height, theme);
    billboardsRef.current.forEach(b => drawBillboard(ctx, b, height, currentBiomeRef.current === 'NIGHT'));
    pipesRef.current.forEach(p => {
      drawPipe(ctx, p.x, 0, PIPE_WIDTH, p.topHeight, true, theme);
      drawPipe(ctx, p.x, p.topHeight + p.gap, PIPE_WIDTH, height - GROUND_HEIGHT - (p.topHeight + p.gap), false, theme);
    });
    drawGround(ctx, width, height, groundOffsetRef.current, theme);
    drawBird(ctx, birdRef.current);
    updateAndDrawParticles(ctx, width, height, theme);

    requestRef.current = requestAnimationFrame(update);
  };

  // --- DRAW FUNCTIONS ---

  const drawBackgroundScenery = (ctx: CanvasRenderingContext2D, width: number, height: number, theme: any) => {
    // Mountains
    ctx.save();
    for (let i = 0; i < 2; i++) {
        const startX = mountainOffsetRef.current + (i * width);
        const baseY = height - GROUND_HEIGHT - 30;
        ctx.beginPath();
        ctx.moveTo(startX, baseY);
        if (currentBiomeRef.current === 'DESERT') {
            // Pyramids
            ctx.lineTo(startX + width * 0.25, baseY - 150);
            ctx.lineTo(startX + width * 0.5, baseY);
            ctx.lineTo(startX + width * 0.75, baseY - 220);
            ctx.lineTo(startX + width, baseY);
        } else {
            // Mountains
            ctx.lineTo(startX + width * 0.2, baseY - 200);
            ctx.lineTo(startX + width * 0.4, baseY - 50);
            ctx.lineTo(startX + width * 0.6, baseY - 300);
            ctx.lineTo(startX + width * 0.8, baseY - 80);
            ctx.lineTo(startX + width, baseY - 150);
            ctx.lineTo(startX + width, baseY);
        }
        ctx.closePath();
        ctx.fillStyle = theme.mountain;
        ctx.fill();
        ctx.strokeStyle = theme.mountainShadow;
        ctx.lineWidth = 2;
        ctx.stroke();
    }
    ctx.restore();

    // Trees / Cacti
    ctx.save();
    const y = height - GROUND_HEIGHT;
    for (let i = 0; i < 2; i++) {
        const startX = treeOffsetRef.current + (i * width);
        ctx.fillStyle = theme.tree; 
        for (let j = 0; j < 8; j++) {
            const tx = startX + j * (width / 8);
            if (currentBiomeRef.current === 'DESERT') {
                 // Cactus
                 ctx.fillRect(tx, y - 50, 10, 50);
                 ctx.fillRect(tx - 10, y - 35, 10, 8);
                 ctx.fillRect(tx - 10, y - 45, 4, 15);
                 ctx.fillRect(tx + 10, y - 40, 10, 8);
                 ctx.fillRect(tx + 16, y - 55, 4, 20);
            } else {
                // Pine Tree
                const th = 60 + Math.random() * 40;
                ctx.beginPath();
                ctx.moveTo(tx, y);
                ctx.lineTo(tx + 15, y - th);
                ctx.lineTo(tx + 30, y);
                ctx.fill();
            }
        }
    }
    ctx.restore();
  };

  const drawBillboard = (ctx: CanvasRenderingContext2D, b: Billboard, height: number, isNight: boolean) => {
    ctx.save();
    const groundY = height - GROUND_HEIGHT;
    const poleH = 220; 
    const boardW = 280; 
    const boardH = 130;
    const x = b.x; 
    const y = groundY - poleH; 
    
    // Pole
    ctx.fillStyle = '#5D4037';
    ctx.fillRect(x - 6, groundY - poleH, 12, poleH);

    // Neon Glow Logic
    if (isNight && b.neonColor) {
        ctx.shadowBlur = 30;
        ctx.shadowColor = b.neonColor;
        ctx.strokeStyle = b.neonColor;
    } else {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#3E2723';
    }

    // Board
    ctx.fillStyle = isNight ? '#101010' : '#FFFFFF';
    ctx.fillRect(x - boardW / 2, y - boardH, boardW, boardH);
    ctx.lineWidth = 6;
    ctx.strokeRect(x - boardW / 2, y - boardH, boardW, boardH);

    // Photo logic
    // If config.isSpecial, use specialImageRef, else use birdImageRef
    const imageToUse = b.config.isSpecial && specialImageRef.current ? specialImageRef.current : birdImageRef.current;
    
    if (imageToUse) {
        const imgSize = 110;
        const padding = 10;
        const imgX = x - boardW / 2 + padding;
        const imgY = y - boardH + padding;
        
        // Draw a fallback rectangle first (so if image is loading/transparent, we see something)
        ctx.fillStyle = '#cc3333'; // Red background for the photo frame
        ctx.fillRect(imgX, imgY, imgSize, imgSize);

        // Draw Image
        ctx.drawImage(imageToUse, imgX, imgY, imgSize, imgSize);
        
        // Border
        ctx.strokeStyle = '#ddd';
        ctx.shadowBlur = 0; 
        ctx.lineWidth = 1;
        ctx.strokeRect(imgX, imgY, imgSize, imgSize);
    }

    // Text
    ctx.shadowBlur = isNight ? 10 : 0;
    ctx.shadowColor = b.neonColor || '#000';
    ctx.fillStyle = isNight ? (b.neonColor || '#FFF') : '#000000';
    // Use smaller font if special because text is long
    const fontSize = b.config.isSpecial ? 13 : 18;
    ctx.font = `900 ${fontSize}px "Pixelify Sans", sans-serif`; 
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    
    const textStartX = x - boardW / 2 + 130;
    const textCenterY = y - boardH / 2;
    const lines = b.config.text.split('\n');
    const lineHeight = b.config.isSpecial ? 18 : 22;
    const totalTextHeight = lines.length * lineHeight;
    const textStartY = textCenterY - (totalTextHeight / 2) + (lineHeight / 2);

    lines.forEach((line, index) => {
        ctx.fillText(line.toUpperCase(), textStartX, textStartY + (index * lineHeight));
    });

    ctx.restore();
  };

  const drawPipe = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, isTop: boolean, theme: any) => {
    ctx.save();
    ctx.translate(0.5, 0.5); 
    
    ctx.fillStyle = theme.pipe;
    ctx.fillRect(x, y, w, h);
    
    ctx.fillStyle = theme.pipeHighlight;
    ctx.fillRect(x + w - 10, y, 6, h); 
    
    // Caps (Snow only for now)
    if (isTop && currentBiomeRef.current === 'SNOW') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(x, y, w, 10);
    }

    const capH = 24;
    const capY = isTop ? y + h - capH : y;
    
    ctx.fillStyle = theme.pipe;
    ctx.fillRect(x - 4, capY, w + 8, capH);
    ctx.fillStyle = theme.pipeHighlight;
    ctx.fillRect(x + w - 6, capY, 6, capH);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
    ctx.strokeRect(x - 4, capY, w + 8, capH);
    ctx.restore();
  };

  const drawGround = (ctx: CanvasRenderingContext2D, width: number, height: number, offset: number, theme: any) => {
    ctx.save();
    const y = height - GROUND_HEIGHT;
    for (let i = 0; i < 2; i++) {
      const dx = offset + i * width;
      ctx.fillStyle = theme.ground;
      ctx.fillRect(dx, y, width, GROUND_HEIGHT);
      ctx.fillStyle = theme.groundAccent;
      ctx.fillRect(dx, y, width, 6); // Top edge
      
      // Texture
      for (let tx = 0; tx < width; tx += 50) {
        if (tx % 100 === 0) {
            ctx.beginPath();
            ctx.moveTo(dx + tx, y);
            ctx.lineTo(dx + tx + 10, y + 10);
            ctx.lineTo(dx + tx + 20, y);
            ctx.fill();
        }
      }
    }
    ctx.restore();
  };

  const drawBird = (ctx: CanvasRenderingContext2D, bird: BirdState) => {
    ctx.save();
    const cx = bird.x + bird.width / 2;
    const cy = bird.y + bird.height / 2;
    ctx.translate(cx, cy);
    if (birdImageRef.current) ctx.drawImage(birdImageRef.current, -bird.width / 2, -bird.height / 2, bird.width, bird.height);
    ctx.restore();
  };

  const updateAndDrawParticles = (ctx: CanvasRenderingContext2D, width: number, height: number, theme: any) => {
    // No particles in desert
    if (currentBiomeRef.current === 'DESERT') return;
    
    ctx.fillStyle = theme.particle;
    particlesRef.current.forEach(p => {
        if (gameStateRef.current === GameState.PLAYING) {
            if (currentBiomeRef.current === 'SNOW') {
                p.y += p.speed; // Falling snow
                p.x -= p.speed * 0.5;
            } else {
                // Static stars, maybe slow drift
                p.x -= 0.1; 
            }
        }
        
        if (p.y > height) { p.y = -5; p.x = Math.random() * width; }
        if (p.x < 0) { p.x = width; }

        ctx.beginPath();
        // Stars are smaller
        const radius = currentBiomeRef.current === 'NIGHT' ? Math.max(0.8, p.r / 2) : p.r;
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
    });
  };

  // Start Loop
  useEffect(() => {
    if (uiState === GameState.LOADING) return; 
    requestRef.current = requestAnimationFrame(update);
    return () => { if (requestRef.current) cancelAnimationFrame(requestRef.current); };
  });

  // Controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => { if (e.code === 'Space' || e.code === 'ArrowUp') flap(); };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [flap]);

  return (
    <div className="relative w-full h-full max-w-[500px] bg-black shadow-2xl overflow-hidden select-none">
      
      {!isOnline && (
         <div className="absolute top-14 left-4 z-40 bg-red-600/80 text-white px-3 py-1 rounded-full flex items-center gap-2 animate-pulse backdrop-blur-sm shadow-md">
            <WifiOff size={16} /> <span className="text-xs font-bold">OFFLINE MODE</span>
         </div>
      )}

      <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer"
        className="absolute top-4 left-4 z-50 flex items-center gap-2 bg-white/10 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/20 text-white hover:bg-white/20 transition-all cursor-pointer no-underline group shadow-lg">
        <Instagram size={18} className="text-[#E1306C]" />
        <span className="text-xs font-bold text-white/90 group-hover:text-white">raj.310sharma</span>
      </a>

      <button onClick={(e) => { e.stopPropagation(); toggleMute(); }} className="absolute top-4 right-4 z-50 text-white bg-black/50 p-2 rounded-full hover:bg-black/70">
        {isMuted ? <VolumeX size={24} /> : <Volume2 size={24} />}
      </button>

      {uiState === GameState.LOADING && (
        <div className="absolute inset-0 bg-black flex flex-col items-center justify-center z-[100] space-y-8 animate-fade-in px-4">
          <div className="text-white font-bold text-center animate-pulse drop-shadow-[0_0_10px_rgba(255,255,255,0.5)] whitespace-pre-wrap leading-relaxed text-sm">
            {`राहों पर नज़र रखना, ये ज़रूरी बात है,
क्योंकि नज़र हटी, तो दुर्घटना है, नहीं बस रात है।
मंज़िल का पता हो गर, तो हौसला भी साथ है,
वरना यहीं, यहीं तक का सफ़र, हर एक मुलाक़ात है।`}
          </div>
          <div className="flex flex-col items-center gap-2 w-full max-w-[250px]">
            <div className="w-full h-6 bg-gray-900 rounded-full overflow-hidden border-2 border-white/50 shadow-[0_0_15px_rgba(112,197,206,0.3)]">
                <div className="h-full bg-gradient-to-r from-[#70C5CE] to-[#5EC75E] transition-all duration-75 ease-linear" style={{ width: `${loadingProgress}%` }} />
            </div>
            <div className="text-white font-mono text-xl font-bold tracking-wider">{loadingProgress}%</div>
          </div>
        </div>
      )}

      <canvas ref={canvasRef} width={360} height={640} className="w-full h-full object-contain block bg-[#1A4A6B]" onMouseDown={(e) => { e.preventDefault(); flap(); }} onTouchStart={(e) => { e.preventDefault(); flap(); }} />

      {uiState !== GameState.SETUP && uiState !== GameState.LOADING && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 text-5xl text-white font-bold drop-shadow-[4px_4px_0_rgba(0,0,0,1)] pointer-events-none z-10">
          {score}
        </div>
      )}

      {uiState === GameState.SETUP && (
        <div className="absolute inset-0 bg-black/90 flex flex-col items-center justify-center p-6 z-30 overflow-y-auto">
          <h1 className="text-3xl text-white font-bold text-center leading-tight mb-4">SETUP PROFILE</h1>
          <div className="flex flex-col gap-6 w-full max-w-[280px]">
            <div className="flex flex-col items-center gap-2">
               <label className="flex flex-col items-center gap-3 cursor-pointer group">
                <div className="w-24 h-24 bg-[#D9D070] border-4 border-white flex items-center justify-center rounded-full group-hover:scale-105 transition-transform animate-pulse shadow-lg">
                  <Upload className="text-black" size={36} />
                </div>
                <span className="text-white font-bold underline decoration-2 underline-offset-4">UPLOAD PHOTO</span>
                <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
              </label>
              <p className="text-white/60 text-xs text-center">Required</p>
            </div>
          </div>
        </div>
      )}

      {uiState === GameState.MENU && (
        <div className="absolute inset-0 bg-black/40 flex flex-col items-center justify-center space-y-6 animate-fade-in z-20">
          <h1 className="text-5xl text-white font-bold tracking-wider drop-shadow-[4px_4px_0_#000] mb-4 text-center leading-tight">
            PIXEL<br />FACE BIRD
          </h1>
          <button onClick={resetGame} className="flex items-center gap-3 px-8 py-3 bg-[#D9D070] border-4 border-black text-white text-2xl font-bold shadow-[4px_4px_0_#000] hover:translate-y-1 hover:shadow-[2px_2px_0_#000] transition-all">
            <Play size={28} /> PLAY
          </button>
          <button onClick={() => { localStorage.removeItem('pixelBirdCharacter'); setUiState(GameState.SETUP); }} className="text-white/60 text-xs hover:text-white underline mt-2">
            Reset Photo
          </button>
        </div>
      )}

      {uiState === GameState.GAME_OVER && (
        <div className="absolute inset-0 bg-black/85 flex flex-col items-center justify-center space-y-4 z-20 animate-fade-in px-4">
          <div className="text-xl font-bold text-[#E07030] mb-2">SCORE: <span className="text-white text-2xl">{score}</span></div>
          <div onClick={resetGame} className="flex flex-col items-center cursor-pointer transform transition hover:scale-[1.02] active:scale-95 w-full">
            <div className="w-72 h-72 rounded-full border-4 border-[#70C5CE] overflow-hidden shadow-[0_0_30px_rgba(112,197,206,0.6)] mb-6 bg-black relative shrink-0 flex items-center justify-center">
              <img src={birdImageRef.current?.src || ''} alt="Player" className="w-full h-full object-contain" />
            </div>
            <h1 className="text-3xl text-white font-bold tracking-wider uppercase text-center drop-shadow-[4px_4px_0_#000] animate-pulse leading-snug">
              JHULA JHUL PER<br />BAAP KO MAT BHUL
            </h1>
            <p className="text-white/50 text-sm mt-3 animate-bounce">(Tap photo to Restart)</p>
          </div>
          <button onClick={(e) => { e.stopPropagation(); setUiState(GameState.MENU); gameStateRef.current = GameState.MENU; }} className="mt-4 text-white/60 underline hover:text-white">
              Back to Menu
          </button>
        </div>
      )}
    </div>
  );
};

export default PixelBird;