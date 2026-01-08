
import React, { useMemo, useRef, useEffect, useState } from 'react';
import { useSpring, animated } from '@react-spring/three';
import { DieState, CLEAR_DURATION } from '../types';
import { getTexture, getJollyTexture, getStoneTexture } from '../utils/diceUtils';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useGameStore } from '../store/gameStore';

interface Props {
  data: DieState;
  isSelected: boolean;
  isUnderThreat?: boolean;
  onSelect: (e: any) => void;
}

export const DieObject: React.FC<Props> = ({ data, isSelected, isUnderThreat, onSelect }) => {
  const [flashIntensity, setFlashIntensity] = useState(0);
  const [sinkProgress, setSinkProgress] = useState(0);
  const groupRef = useRef<THREE.Group>(null);
  
  // Connect to the Logic Clock
  const gameTime = useGameStore(state => state.gameTime);
  
  const isClearing = data.status === 'clearing';
  const prevStatus = useRef(data.status);

  const textures = useMemo(() => {
    return [1, 2, 3, 4, 5, 6].map(n => getTexture(n));
  }, []);

  const jollyTexture = useMemo(() => getJollyTexture(), []);
  const stoneTexture = useMemo(() => getStoneTexture(), []);

  // VISUAL: Frozen Ice Material
  // Purely visual, no logic dependency
  const iceMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: "#E0F7FA",
    emissive: "#00F0FF",
    emissiveIntensity: 0.3,
    transparent: true,
    opacity: 0.5,
    roughness: 0.1,
    metalness: 0.1,
    depthWrite: false, // Ensures inner die faces render correctly behind the ice
    side: THREE.FrontSide
  }), []);

  useFrame((state) => {
    // Shatter/Clear animation logic using LOGICAL TIME
    if (isClearing && data.clearingStartTime) {
      const elapsed = gameTime - data.clearingStartTime; // Difference in Game Time
      if (elapsed < 200) {
        setFlashIntensity(1 - elapsed / 200);
      } else {
        setFlashIntensity(0);
      }
      if (elapsed > 200) {
        const p = (elapsed - 200) / (CLEAR_DURATION - 200);
        setSinkProgress(Math.min(p, 1));
      }
    }

    // Shake effect when under threat (Visual only, frame-based noise is fine)
    if (groupRef.current) {
      if (isUnderThreat && data.status === 'idle') {
        const intensity = 0.06;
        groupRef.current.position.x = (Math.random() - 0.5) * intensity;
        groupRef.current.position.z = (Math.random() - 0.5) * intensity;
        groupRef.current.rotation.x = (Math.random() - 0.5) * intensity * 0.5;
        groupRef.current.rotation.z = (Math.random() - 0.5) * intensity * 0.5;
      } else {
        // Reset to original state if not shaking
        groupRef.current.position.x = 0;
        groupRef.current.position.z = 0;
        groupRef.current.rotation.x = 0;
        groupRef.current.rotation.z = 0;
      }
    }
  });

  const { position, quaternion, scaleFactor } = useSpring({
    position: [data.gridPos.x, data.y - sinkProgress * 2, data.gridPos.z],
    quaternion: [data.rotation.x, data.rotation.y, data.rotation.z, data.rotation.w], 
    scaleFactor: isClearing ? 1 - sinkProgress : 1,
    config: { tension: 600, friction: 35 }
  });

  const [{ scale }, springApi] = useSpring(() => ({
    scale: [1, 1, 1],
    config: { tension: 500, friction: 15 }
  }));

  useEffect(() => {
    if (prevStatus.current === 'falling' && data.status === 'idle') {
        springApi.start({
            from: { scale: [1.15, 0.85, 1.15] },
            to: { scale: [1, 1, 1] },
        });
    }
    prevStatus.current = data.status;
  }, [data.status, springApi]);

  const materials = useMemo(() => {
      const matProps = { roughness: 0.1, metalness: 0.1 };
      
      if (data.isStone) {
          return Array(6).fill(0).map(() => new THREE.MeshStandardMaterial({
              map: stoneTexture,
              roughness: 1.0, 
              metalness: 0.0,
              transparent: false,
          }));
      }

      if (data.isJolly) {
          return Array(6).fill(0).map(() => new THREE.MeshStandardMaterial({ 
            map: jollyTexture, 
            ...matProps,
            transparent: false, 
            emissive: "#ffffff",
            emissiveMap: jollyTexture,
            emissiveIntensity: 1.8 
          }));
      }

      return [
          new THREE.MeshStandardMaterial({ map: textures[2], ...matProps }), // +X
          new THREE.MeshStandardMaterial({ map: textures[3], ...matProps }), // -X
          new THREE.MeshStandardMaterial({ map: textures[0], ...matProps }), // +Y
          new THREE.MeshStandardMaterial({ map: textures[5], ...matProps }), // -Y
          new THREE.MeshStandardMaterial({ map: textures[1], ...matProps }), // +Z
          new THREE.MeshStandardMaterial({ map: textures[4], ...matProps }), // -Z
      ];
  }, [textures, jollyTexture, stoneTexture, data.isJolly, data.isStone]);

  return (
    <animated.group
      position={position as any}
      quaternion={quaternion as any}
      scale={scaleFactor.to(s => [s, s, s]) as any}
    >
      <group ref={groupRef}>
        <mesh raycast={() => null} castShadow receiveShadow>
          <boxGeometry args={[0.94, 0.94, 0.94]} />
          {materials.map((mat, i) => (
              <primitive 
                object={mat} 
                attach={`material-${i}`} 
                key={i} 
                emissiveIntensity={flashIntensity * 5 + (data.isJolly ? 1.8 : 0)}
              />
          ))}
        </mesh>

        {/* VISUAL: Frozen Ice Block Wrapper */}
        {data.isFrozen && (
            <mesh raycast={() => null}>
                <boxGeometry args={[1.05, 1.05, 1.05]} />
                <primitive object={iceMaterial} attach="material" />
            </mesh>
        )}

        <mesh userData={{ type: 'die', id: data.id, status: data.status, isStone: data.isStone, isFrozen: data.isFrozen }}>
          <boxGeometry args={[1, 1, 1]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        
        {isSelected && !isClearing && !data.isStone && !data.isFrozen && (
          <group raycast={() => null}>
            <lineSegments>
              <edgesGeometry args={[new THREE.BoxGeometry(0.98, 0.98, 0.98)]} />
              <lineBasicMaterial color={data.isJolly ? "#ffffff" : "#00ffff"} linewidth={4} transparent opacity={0.8} />
            </lineSegments>
            <mesh scale={[1.05, 1.05, 1.05]}>
              <boxGeometry args={[1, 1, 1]} />
              <meshBasicMaterial color={data.isJolly ? "#ffffff" : "#00ffff"} transparent opacity={0.15} wireframe />
            </mesh>
          </group>
        )}
      </group>
    </animated.group>
  );
};
