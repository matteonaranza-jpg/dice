
import * as THREE from 'three';
import { DieState } from '../types';

// Standard D6: Opposite sides sum to 7
export const INITIAL_FACES = {
  top: 1,
  bottom: 6,
  front: 2,
  back: 5,
  left: 4,
  right: 3,
};

// Color mapping: Only 1 is red, others are black
export const NUMBER_COLORS: Record<number, string> = {
  1: '#D32F2F', // Signature Red
  2: '#1A1A1A', // Deep Black
  3: '#1A1A1A',
  4: '#1A1A1A',
  5: '#1A1A1A',
  6: '#1A1A1A',
};

const textureCache: Record<string, THREE.CanvasTexture> = {};

export const getStoneTexture = (): THREE.CanvasTexture => {
  const cacheKey = 'stone-die-texture';
  if (textureCache[cacheKey]) return textureCache[cacheKey];

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  
  if (ctx) {
    // Sfondo grigio ardesia
    ctx.fillStyle = '#4A4A4A';
    ctx.fillRect(0, 0, 256, 256);

    // Effetto noise/roccia per texture ruvida
    for (let i = 0; i < 2000; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const size = Math.random() * 2 + 1;
      const brightness = Math.random() * 40 - 20;
      ctx.fillStyle = `rgba(${74 + brightness}, ${74 + brightness}, ${74 + brightness}, 0.5)`;
      ctx.fillRect(x, y, size, size);
    }

    // Crepe superficiali
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.random() * 256, Math.random() * 256);
      ctx.lineTo(Math.random() * 256, Math.random() * 256);
      ctx.stroke();
    }

    // Bordo smussato scuro
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 248);
  }
  
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  textureCache[cacheKey] = texture;
  return texture;
};

export const getJollyTexture = (): THREE.CanvasTexture => {
  const cacheKey = 'jolly-rainbow-vibrant';
  if (textureCache[cacheKey]) return textureCache[cacheKey];

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  
  if (ctx) {
    // Gradiente arcobaleno più complesso e vibrante
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#ff0000');   // Rosso
    grad.addColorStop(0.16, '#ff8000'); // Arancio
    grad.addColorStop(0.33, '#ffff00'); // Giallo
    grad.addColorStop(0.5, '#00ff00');  // Verde
    grad.addColorStop(0.66, '#00ffff'); // Ciano
    grad.addColorStop(0.83, '#0000ff'); // Blu
    grad.addColorStop(1, '#ff00ff');    // Viola
    
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Effetto bagliore interno per profondità
    const shine = ctx.createRadialGradient(128, 128, 50, 128, 128, 180);
    shine.addColorStop(0, 'rgba(255,255,255,0.4)');
    shine.addColorStop(1, 'rgba(0,0,0,0.2)');
    ctx.fillStyle = shine;
    ctx.fillRect(0, 0, 256, 256);

    // Bordo metallico sottile
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.strokeRect(4, 4, 248, 248);
  }
  
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  textureCache[cacheKey] = texture;
  return texture;
};

export const getTexture = (number: number, color: string = '#fdfdfd', textColor?: string): THREE.CanvasTexture => {
  const cacheKey = `${number}-${color}-${textColor || 'default'}`;
  if (textureCache[cacheKey]) return textureCache[cacheKey];

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  
  if (ctx) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 128, 128);
    
    const grad = ctx.createRadialGradient(64, 64, 40, 64, 64, 90);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.03)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    ctx.lineWidth = 4;
    ctx.strokeStyle = '#e0e0e0';
    ctx.strokeRect(2, 2, 124, 124);

    // Gestione icone e numeri
    if (number === 0) {
      // Jolly Question Mark icon
      ctx.fillStyle = textColor || '#1A1A1A';
      ctx.font = 'bold 80px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 64, 64);
    } else if (number === -1) {
      // BLANK texture - do nothing else
    } else if (number === -2) {
      // STONE Preview (Tappetino scuro senza icone)
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fillRect(10, 10, 108, 108);
    } else {
      // Standard Dots for 1-6
      ctx.fillStyle = textColor || NUMBER_COLORS[number] || '#1A1A1A';
      
      const r = number === 1 ? 16 : 9; 
      const c = 64; 
      const q1 = 34; 
      const q3 = 94; 

      const drawDot = (x: number, y: number) => {
        ctx.beginPath();
        ctx.shadowColor = 'rgba(0,0,0,0.1)';
        ctx.shadowBlur = 2;
        ctx.shadowOffsetY = 1;
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      };

      if (number % 2 === 1) drawDot(c, c);
      if (number > 1) { drawDot(q1, q1); drawDot(q3, q3); }
      if (number > 3) { drawDot(q3, q1); drawDot(q1, q3); }
      if (number === 6) { drawDot(q1, c); drawDot(q3, c); }
    }
  }
  
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  textureCache[cacheKey] = texture;
  return texture;
};

export const calculateWorldRotation = (currentRot: {x: number, y: number, z: number, w: number}, axis: 'x' | 'z', dir: 1 | -1) => {
    const currentQuat = new THREE.Quaternion(currentRot.x, currentRot.y, currentRot.z, currentRot.w);
    
    // Explicitly define World Axes
    // X-axis (1, 0, 0) is for Up/Down movement (Pitch)
    // Z-axis (0, 0, 1) is for Left/Right movement (Roll)
    const worldAxis = new THREE.Vector3(axis === 'x' ? 1 : 0, 0, axis === 'z' ? 1 : 0);
    
    const angle = dir * (Math.PI / 2);
    const rotQuat = new THREE.Quaternion().setFromAxisAngle(worldAxis, angle);
    
    // Use premultiply to apply rotation in World Space (Scene axes), not Local Object axes
    currentQuat.premultiply(rotQuat);
    currentQuat.normalize();
    
    return { x: currentQuat.x, y: currentQuat.y, z: currentQuat.z, w: currentQuat.w };
};

export const rotateFaces = (current: DieState['faces'], axis: 'x' | 'z', dir: 1 | -1): DieState['faces'] => {
  const next = { ...current };
  if (axis === 'x') {
    if (dir === 1) {
      // Down (+Z) Roll around X
      next.top = current.back; next.front = current.top; next.bottom = current.front; next.back = current.bottom;
    } else {
      // Up (-Z) Roll around X
      next.top = current.front; next.back = current.top; next.bottom = current.back; next.front = current.bottom;
    }
  } else {
    if (dir === 1) {
      // Left (-X) Roll around Z
      next.top = current.right; next.left = current.top; next.bottom = current.left; next.right = current.bottom;
    } else {
      // Right (+X) Roll around Z
      next.top = current.left; next.right = current.top; next.bottom = current.right; next.left = current.bottom;
    }
  }
  return next;
};
