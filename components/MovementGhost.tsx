import React, { useMemo } from 'react';
import * as THREE from 'three';
import { getTexture } from '../utils/diceUtils';

interface MovementGhostProps {
  x: number;
  z: number;
  y: number;
  rotation: { x: number; y: number; z: number; w: number };
  onActivated: () => void;
  isClosest?: boolean;
  isJolly?: boolean;
  willMatch?: boolean; // New prop for match prediction feedback
}

export const MovementGhost: React.FC<MovementGhostProps> = ({ x, z, y, rotation, onActivated, isClosest, isJolly, willMatch }) => {
  const name = `GHOST_${x}_${z}`;

  // Color Logic: 
  // - Default Ghost: Cyan rgba(0, 234, 255, 0.4)
  // - Match Prediction: Green rgba(74, 222, 128, 0.6) (#4ade80)
  const ghostColor = willMatch ? 'rgba(74, 222, 128, 0.6)' : 'rgba(0, 234, 255, 0.4)';
  const emissiveColor = willMatch ? '#22c55e' : '#00ffff';
  const outlineColor = willMatch ? '#22c55e' : '#00ffff';
  const emissiveInt = willMatch ? 1.5 : (isClosest ? 0.3 : 0.1);

  // Materiali per la rappresentazione del ghost
  const materials = useMemo(() => {
    if (isJolly) {
      // Per il Jolly: Tappetino colorato semitrasparente
      const emptyTexture = getTexture(-1, ghostColor);
      return new THREE.MeshStandardMaterial({
        map: emptyTexture,
        transparent: true,
        opacity: 0.7,
        roughness: 0.1,
        metalness: 0.1,
        emissive: emissiveColor,
        emissiveIntensity: willMatch ? 2.0 : (isClosest ? 1.0 : 0.5),
        depthWrite: false,
        side: THREE.DoubleSide,
      });
    }

    // Mappatura normale per dadi standard (cubo con numeri)
    // Usiamo ghostColor per "tintare" la texture generata
    const textures = [1, 2, 3, 4, 5, 6].map(n => getTexture(n, ghostColor, willMatch ? '#ffffff' : '#000000'));
    const faceIndices = [2, 3, 0, 5, 1, 4];
    
    return faceIndices.map(idx => new THREE.MeshStandardMaterial({
      map: textures[idx],
      transparent: true,
      opacity: 1.0, 
      roughness: 0.1,
      metalness: 0.1,
      emissive: emissiveColor,
      emissiveIntensity: emissiveInt,
      emissiveMap: textures[idx], 
      depthWrite: false, 
      side: THREE.FrontSide,
    }));
  }, [isClosest, isJolly, willMatch, ghostColor, emissiveColor, emissiveInt]);

  return (
    <group position={[x, y + (isJolly ? -0.45 : 0.02), z]} quaternion={isJolly ? [0, 0, 0, 1] : [rotation.x, rotation.y, rotation.z, rotation.w]}>
      
      {/* Rappresentazione Visiva */}
      <mesh raycast={() => null} material={materials}>
        {/* Se Jolly, è un "tappetino" (box appiattito), altrimenti un cubo intero */}
        <boxGeometry args={[0.96, isJolly ? 0.05 : 0.96, 0.96]} />
        
        {/* Bordi evidenziati */}
        <lineSegments>
            <edgesGeometry args={[new THREE.BoxGeometry(0.96, isJolly ? 0.05 : 0.96, 0.96)]} />
            <lineBasicMaterial color={outlineColor} transparent opacity={willMatch ? 0.8 : 0.3} />
        </lineSegments>
      </mesh>

      {/* Collider Invisibile (Target per il click) */}
      <mesh 
        name={name} 
        userData={{ type: 'ghost', onActivated }} 
        quaternion={[0, 0, 0, 1]} 
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
};
