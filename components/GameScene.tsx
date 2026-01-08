
import React, { useRef, useState, useMemo, useCallback } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Stars, Html } from '@react-three/drei';
import { useGameStore } from '../store/gameStore';
import { DieObject } from './DieObject';
import { MovementGhost } from './MovementGhost';
import { LandingMarker } from './LandingMarker';
import { SnowParticles } from './SnowParticles';
import { GRID_ROWS, GRID_COLS, SPAWN_INTERVAL } from '../types';
import { predictMoveOutcome } from '../utils/gameLogic';
import * as THREE_CORE from 'three';

const WARNING_WINDOW = 2000;
const THREE = THREE_CORE;

const DangerBeam: React.FC<{ x: number, z: number, targetY: number }> = ({ x, z, targetY }) => {
  const meshRef = useRef<THREE_CORE.Mesh>(null);
  const beamHeight = 20;

  useFrame((state) => {
    if (meshRef.current) {
      const t = state.clock.getElapsedTime();
      const material = meshRef.current.material as THREE_CORE.MeshStandardMaterial;
      material.opacity = 0.15 + Math.sin(t * 15) * 0.1;
      material.emissiveIntensity = 2.0 + Math.sin(t * 15) * 1.0;
    }
  });

  return (
    <mesh 
      ref={meshRef} 
      position={[x, targetY + beamHeight / 2 - 0.5, z]} 
      raycast={() => null}
    >
      <cylinderGeometry args={[0.45, 0.45, beamHeight, 8]} />
      <meshStandardMaterial 
        color="#ff0000" 
        emissive="#ff0000" 
        transparent 
        opacity={0.2} 
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );
};

const ScorePopups: React.FC = () => {
    const popups = useGameStore(state => state.scorePopups);
    return (
        <>
            {popups.map(p => (
                <Html key={p.id} position={[p.x, p.y, p.z]} center distanceFactor={10}>
                    <div className="pointer-events-none select-none">
                        <div 
                            style={{ 
                                animation: 'scoreFloat 1.5s ease-out forwards',
                                color: '#00F0FF',
                                fontFamily: '"VT323", monospace',
                                fontSize: '3rem',
                                fontWeight: 'bold',
                                textShadow: '2px 2px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000'
                            }}
                        >
                            +{p.value}
                        </div>
                    </div>
                    <style>{`
                        @keyframes scoreFloat {
                            0% { transform: translateY(0) scale(0.5); opacity: 0; }
                            20% { transform: translateY(-20px) scale(1.2); opacity: 1; }
                            100% { transform: translateY(-100px) scale(1); opacity: 0; }
                        }
                    `}</style>
                </Html>
            ))}
        </>
    );
};

const ParticleFeedback: React.FC = () => {
    const dice = useGameStore(state => state.dice);
    const gameTime = useGameStore(state => state.gameTime);
    const pointsRef = useRef<THREE_CORE.Points>(null);
    const particlesCount = 400; 
    
    const [positions, colors] = useMemo(() => {
        const pos = new Float32Array(particlesCount * 3);
        const colorsArr = new Float32Array(particlesCount * 3);
        for(let i=0; i<particlesCount; i++) {
            pos[i*3] = 0; pos[i*3+1] = -20; pos[i*3+2] = 0;
            colorsArr[i*3] = 0; colorsArr[i*3+1] = 1; colorsArr[i*3+2] = 1; // Default Cyan
        }
        return [pos, colorsArr];
    }, []);

    const activeParticles = useRef<{x:number, y:number, z:number, vx:number, vy:number, vz:number, life:number, color: [number, number, number]}[]>([]);

    useFrame((state, delta) => {
        // Use gameTime for filtering
        const clearingDice = dice.filter(d => d.status === 'clearing' && d.clearingStartTime && (gameTime - d.clearingStartTime < 50));
        
        clearingDice.forEach(d => {
            const count = d.isDummy ? 25 : 12; 
            for(let i=0; i<count; i++) {
                activeParticles.current.push({
                    x: d.gridPos.x + (Math.random()-0.5)*0.5,
                    y: d.y + (Math.random()-0.5)*0.5,
                    z: d.gridPos.z + (Math.random()-0.5)*0.5,
                    vx: (Math.random()-0.5)*12,
                    vy: Math.random()*15,
                    vz: (Math.random()-0.5)*12,
                    life: 1.0,
                    color: d.isDummy ? [1, 0.2, 0] : [0, 1, 1] 
                });
            }
        });

        if (pointsRef.current) {
            const attrPos = pointsRef.current.geometry.attributes.position;
            const attrCol = pointsRef.current.geometry.attributes.color;
            if (activeParticles.current.length > particlesCount) activeParticles.current = activeParticles.current.slice(-particlesCount);
            for(let i=0; i<particlesCount; i++) {
                const p = activeParticles.current[i];
                if (p && p.life > 0) {
                    p.x += p.vx * delta; p.y += p.vy * delta; p.z += p.vz * delta; p.vy -= 25 * delta; p.life -= delta * 2.0;
                    attrPos.setXYZ(i, p.x, p.y, p.z);
                    attrCol.setXYZ(i, p.color[0], p.color[1], p.color[2]);
                } else {
                    attrPos.setXYZ(i, 0, -20, 0);
                }
            }
            attrPos.needsUpdate = true;
            attrCol.needsUpdate = true;
        }
    });

    return (
        <points ref={pointsRef}>
            <bufferGeometry>
                <bufferAttribute attach="attributes-position" array={positions} itemSize={3} />
                <bufferAttribute attach="attributes-color" array={colors} itemSize={3} />
            </bufferGeometry>
            <pointsMaterial size={0.15} vertexColors transparent opacity={0.8} blending={THREE.AdditiveBlending} />
        </points>
    );
};

const LandingMarkers: React.FC = () => {
    // Read state directly from store, no local logic
    const { dice, nextSpawnPos, nextSpawnValue, nextSpawnIsJolly, nextSpawnIsStone, nextSpawnIsFrozen, isFrozen, tutorialActive, showSpawnWarning } = useGameStore();
    
    const fallingDice = useMemo(() => dice.filter(d => d.status === 'falling'), [dice]);
    const nextSpawnTargetY = useMemo(() => dice.filter(d => d.gridPos.x === nextSpawnPos.x && d.gridPos.z === nextSpawnPos.z && d.status !== 'clearing').length, [dice, nextSpawnPos]);
    
    // UI PREDICTION SOURCE OF TRUTH
    // CRITICAL: We now use the state directly. The store calculates this ahead of time.
    // If nextSpawnIsFrozen is true, we pass it to LandingMarker which handles the '?' visualization.
    const isNextSpawnFrozen = nextSpawnIsFrozen; 

    // SOURCE OF TRUTH OVERRIDE
    // Since we are not predicting, we pass the raw values.
    // LandingMarker handles the isFrozenDie prop priority (Frozen > others).
    // If isNextSpawnFrozen is true, LandingMarker will ignore previewValue and show '?'.
    const previewValue = nextSpawnValue;

    return (
        <group>
            {showSpawnWarning && !isFrozen && !tutorialActive && (
                <>
                    <LandingMarker 
                        key="next-spawn-warning" 
                        x={nextSpawnPos.x} 
                        z={nextSpawnPos.z} 
                        targetY={nextSpawnTargetY} 
                        value={previewValue} 
                        isWarning={true} 
                        isJolly={nextSpawnIsJolly}
                        isStone={nextSpawnIsStone}
                        isFrozenDie={isNextSpawnFrozen}
                    />
                    <DangerBeam x={nextSpawnPos.x} z={nextSpawnPos.z} targetY={nextSpawnTargetY} />
                </>
            )}
            {fallingDice.map(d => (
                <LandingMarker 
                    key={`landing-${d.id}`} 
                    x={d.gridPos.x} 
                    z={d.gridPos.z} 
                    targetY={d.targetY} 
                    value={d.value} 
                    isWarning={false} 
                    isJolly={d.isJolly} 
                    isStone={d.isStone}
                    isFrozenDie={d.isFrozen}
                />
            ))}
        </group>
    );
};

// ... (GridSlot, GridArena, InteractionPlane, DieShadows remain identical)
// Repeating minimal definitions to avoid breaking the file structure
const GridSlot: React.FC<{ x: number, z: number }> = ({ x, z }) => {
    return (
        <group position={[x, -0.55, z]}>
            <mesh receiveShadow raycast={() => null}>
                <boxGeometry args={[0.92, 0.1, 0.92]} />
                <meshStandardMaterial color="#0b0b15" roughness={0.2} metalness={0.8} />
            </mesh>
            <lineSegments raycast={() => null}>
                <edgesGeometry args={[new THREE.BoxGeometry(0.92, 0.1, 0.92)]} />
                <lineBasicMaterial color="#00F0FF" transparent opacity={0.3} />
            </lineSegments>
        </group>
    );
};
const GridArena: React.FC = () => {
    const slots = useMemo(() => {
        const s = [];
        for (let x = 0; x < GRID_ROWS; x++) {
            for (let z = 0; z < GRID_COLS; z++) s.push(<GridSlot key={`${x}-${z}`} x={x} z={z} />);
        }
        return s;
    }, []);
    const centerX = (GRID_ROWS - 1) / 2;
    const centerZ = (GRID_COLS - 1) / 2;
    const width = GRID_ROWS;
    const depth = GRID_COLS;
    const borderThickness = 0.15;
    const borderColor = "#BC13FE"; 
    return (
        <group>
            {slots}
            <group position={[centerX, -0.5, centerZ]} raycast={() => null}>
                <mesh position={[0, 0, -depth/2 - borderThickness/2]}><boxGeometry args={[width + borderThickness*2, 0.2, borderThickness]} /><meshStandardMaterial color={borderColor} emissive={borderColor} emissiveIntensity={2} /></mesh>
                <mesh position={[0, 0, depth/2 + borderThickness/2]}><boxGeometry args={[width + borderThickness*2, 0.2, borderThickness]} /><meshStandardMaterial color={borderColor} emissive={borderColor} emissiveIntensity={2} /></mesh>
                <mesh position={[-width/2 - borderThickness/2, 0, 0]}><boxGeometry args={[borderThickness, 0.2, depth]} /><meshStandardMaterial color={borderColor} emissive={borderColor} emissiveIntensity={2} /></mesh>
                <mesh position={[width/2 + borderThickness/2, 0, 0]}><boxGeometry args={[borderThickness, 0.2, depth]} /><meshStandardMaterial color={borderColor} emissive={borderColor} emissiveIntensity={2} /></mesh>
            </group>
        </group>
    );
};
const InteractionPlane: React.FC = () => {
    const { selectedDieId, moveSelectedDieTo, getValidMoves, selectDie, dice, ruleset } = useGameStore();
    const { raycaster, scene } = useThree();
    const [clickStartPos, setClickStartPos] = useState<{x: number, y: number} | null>(null);
    const catcherRef = useRef<THREE_CORE.Mesh>(null);

    const validMoves = useMemo(() => {
        if (!selectedDieId) return [];
        return getValidMoves().map(mv => {
             const outcome = predictMoveOutcome(dice, selectedDieId, mv.x, mv.z, ruleset);
             if (!outcome) return null;
            return {
                x: outcome.x,
                z: outcome.z,
                isJolly: outcome.isJolly, 
                futureRotation: outcome.futureRotation,
                targetY: outcome.targetY,
                willMatch: outcome.willMatch
            };
        }).filter(Boolean) as any[]; 
    }, [selectedDieId, getValidMoves, dice, ruleset]);

    const handleInteraction = useCallback(() => {
        const allHits = raycaster.intersectObjects(scene.children, true);
        for (const hit of allHits) {
            if (hit.object === catcherRef.current) continue;
            const userData = hit.object.userData;
            if (!userData) continue;

            if (userData.type === 'ghost') {
                if (userData.onActivated) userData.onActivated();
                return; 
            } else if (userData.type === 'die') {
                if (userData.status !== 'clearing') {
                    if (userData.isStone) return;
                    if (userData.id === selectedDieId) selectDie(null); 
                    else selectDie(userData.id);
                    return; 
                }
            }
        }
        selectDie(null);
    }, [raycaster, scene, selectedDieId, selectDie]);

    const handlePointerDown = (e: any) => setClickStartPos({ x: e.clientX, y: e.clientY });
    const handlePointerUp = (e: any) => {
        if (!clickStartPos) return;
        const dist = Math.sqrt(Math.pow(e.clientX - clickStartPos.x, 2) + Math.pow(e.clientY - clickStartPos.y, 2));
        if (dist < 10) handleInteraction();
        setClickStartPos(null);
    };

    return (
        <group>
            {validMoves.map(mv => (
                <MovementGhost 
                    key={`ghost-${mv.x}-${mv.z}`}
                    x={mv.x}
                    z={mv.z}
                    y={mv.targetY}
                    isJolly={mv.isJolly}
                    rotation={mv.futureRotation}
                    willMatch={mv.willMatch}
                    onActivated={() => moveSelectedDieTo(mv.x, mv.z)}
                />
            ))}
            <mesh ref={catcherRef} rotation={[-Math.PI/2, 0, 0]} position={[(GRID_ROWS-1)/2, -0.5, (GRID_COLS-1)/2]} onPointerDown={handlePointerDown} onPointerUp={handlePointerUp}>
                <planeGeometry args={[GRID_ROWS * 4, GRID_COLS * 4]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} /> 
            </mesh>
        </group>
    );
};
const DieShadows: React.FC = () => {
    const dice = useGameStore(state => state.dice);
    const shadows = useMemo(() => {
        return dice.filter(d => d.status !== 'clearing').map(d => (
            <mesh key={`shadow-${d.id}`} position={[d.gridPos.x, -0.49, d.gridPos.z]} rotation={[-Math.PI/2, 0, 0]} raycast={() => null}>
                <planeGeometry args={[0.92, 0.92]} /><meshBasicMaterial color="#000000" transparent opacity={0.6} />
            </mesh>
        ));
    }, [dice]);
    return <group>{shadows}</group>;
};

export const GameScene: React.FC = () => {
  const { dice, updateGame, selectDie, selectedDieId, isPlaying, nextSpawnPos, isFrozen, tutorialActive, showSpawnWarning } = useGameStore();
  const controlsRef = useRef<any>(null);
  
  // THE HEARTBEAT: Only call updateGame. Logic is in the store.
  useFrame((state, delta) => {
    if (!isPlaying) return;
    updateGame(delta);
  });
  
  const centerX = (GRID_ROWS - 1) / 2;
  const centerZ = (GRID_COLS - 1) / 2;

  const underThreatDieId = useMemo(() => {
    if (!showSpawnWarning || isFrozen || tutorialActive) return null;
    const die = dice.find(d => d.gridPos.x === nextSpawnPos.x && d.gridPos.z === nextSpawnPos.z && d.status === 'idle');
    return die ? die.id : null;
  }, [showSpawnWarning, dice, nextSpawnPos, isFrozen, tutorialActive]);

  return (
    <>
      <color attach="background" args={['#050510']} />
      <PerspectiveCamera makeDefault position={[centerX + 8, 12, centerZ + 8]} />
      <OrbitControls ref={controlsRef} target={[centerX, 0, centerZ]} enablePan={false} minPolarAngle={0.2} maxPolarAngle={Math.PI / 2.3} minDistance={8} maxDistance={22} enableDamping={true} dampingFactor={0.07} rotateSpeed={0.6} makeDefault />
      <ambientLight intensity={0.6} color="#ffffff" />
      <directionalLight position={[10, 20, 10]} intensity={1.2} color="#ffffff" castShadow shadow-mapSize={[1024, 1024]} />
      <pointLight position={[centerX, 10, centerZ]} intensity={0.8} distance={30} color="#ffffff" />
      <Stars radius={100} depth={50} count={3000} factor={4} saturation={0} fade speed={1.0} />
      <group>
        <GridArena />
        <InteractionPlane />
        <DieShadows />
        <ParticleFeedback />
        <ScorePopups />
        <LandingMarkers />
        {isFrozen && <SnowParticles />}
      </group>
      <group>
        {dice.map(die => (
          <DieObject key={die.id} data={die} isSelected={selectedDieId === die.id} isUnderThreat={underThreatDieId === die.id} onSelect={() => { if (selectedDieId !== die.id) selectDie(die.id); }} />
        ))}
      </group>
    </>
  );
};
