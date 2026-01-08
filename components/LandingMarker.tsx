
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getTexture, getJollyTexture, getStoneTexture } from '../utils/diceUtils';
import { useGameStore } from '../store/gameStore';

interface LandingMarkerProps {
  x: number;
  z: number;
  targetY: number;
  value: number;
  isWarning?: boolean; 
  isJolly?: boolean;
  isStone?: boolean;
  isFrozenDie?: boolean; // New prop for Frozen Die preview
}

export const LandingMarker: React.FC<LandingMarkerProps> = ({ x, z, targetY, value, isWarning, isJolly, isStone, isFrozenDie }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  // This tracks the Global Freeze Powerup state, not the individual die state
  const isGlobalFreezeActive = useGameStore(state => state.isFrozen);

  // COLOR SOURCE OF TRUTH
  // Fixed Bug: Stone dice previously forced a Grey color during warning.
  // Now, if isWarning is true, we ALWAYS return RED to indicate danger/spawn,
  // regardless of die type (Stone, Frozen, Jolly, Standard).
  const bgColor = isWarning ? 'rgba(255, 0, 0, 0.9)' : 'rgba(0, 234, 255, 0.3)';
  
  // TEXTURE SOURCE OF TRUTH
  // The texture is decided strictly by the die type props.
  // Priority: Frozen > Stone > Jolly > Value
  const texture = useMemo(() => {
    // 1. FROZEN DIE PREVIEW
    // If the next spawn is Frozen, we ALWAYS show '?' (texture 0).
    // This overrides any other value.
    if (isFrozenDie) {
        return getTexture(0, bgColor, '#ffffff');
    }

    // 2. STONE DIE
    if (isStone) {
      // Warning phase shows '?' (mystery) for Stone as well, as requested.
      if (isWarning) return getTexture(0, bgColor, '#ffffff');
      return getStoneTexture();
    }
    
    // 3. JOLLY (RAINBOW) DIE
    if (isJolly) {
      // In Warning/Preview phase, Jolly shows '?' just like Frozen.
      if (isWarning) return getTexture(0, bgColor, '#ffffff');
      return getJollyTexture();
    }

    // 4. STANDARD DIE
    // Shows the specific number value (1-6)
    return getTexture(value, bgColor, '#ffffff');
  }, [value, bgColor, isJolly, isWarning, isStone, isFrozenDie]);

  useFrame((state) => {
    if (meshRef.current) {
        const material = meshRef.current.material as THREE.MeshStandardMaterial;
        const t = state.clock.getElapsedTime();
        
        if (isWarning && !isGlobalFreezeActive) {
            const alphaPulse = 0.6 + Math.sin(t * 12) * 0.3;
            material.opacity = alphaPulse;
            material.emissiveIntensity = 1.0 + Math.sin(t * 12) * 1.0;
        } else {
            material.opacity = 0.4 + Math.sin(t * 4) * 0.1;
            material.emissiveIntensity = 0.5;
        }
    }
  });

  return (
    <group position={[x, targetY - 0.48, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh ref={meshRef} raycast={() => null}>
        <planeGeometry args={[0.92, 0.92]} />
        <meshStandardMaterial 
          map={texture}
          transparent={true}
          opacity={0.8}
          // EMISSIVE COLOR FIX:
          // Previously Stone forced "#333333". Now all warnings use "#ff0000".
          emissive={isWarning && !isGlobalFreezeActive ? "#ff0000" : "#00ffff"}
          emissiveIntensity={1.0}
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  );
};
