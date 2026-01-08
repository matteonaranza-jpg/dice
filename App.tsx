
import React, { useEffect, useState, useRef, useMemo } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { GameScene } from './components/GameScene';
import { useGameStore, getLevelTargets } from './store/gameStore';
import { Pause, Trophy, AlertTriangle, Heart, Play, Home, Dices, Star, CheckCircle2, Target, Award, Repeat, Check, Lock, ChevronLeft, Map as MapIcon, X, Info, Snowflake, AlertCircle, Sparkles, Coins, Zap } from 'lucide-react';
import { audioService } from './services/audioService';
import { FREEZE_DURATION, FREEZE_COST, FREEZE_COOLDOWN } from './types';
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { getTexture, getJollyTexture } from './utils/diceUtils';
import { Float, Stars, Text3D } from '@react-three/drei';

// --- MENU 3D BACKGROUND COMPONENTS ---

const MenuFallingDie: React.FC<{ index: number }> = ({ index }) => {
    const meshRef = useRef<THREE.Group>(null);
    const [speed] = useState(1 + Math.random() * 2);
    const [rotSpeed] = useState({ 
        x: (Math.random() - 0.5) * 2, 
        y: (Math.random() - 0.5) * 2 
    });
    
    // Reset position logic
    const reset = () => {
        if (!meshRef.current) return;
        meshRef.current.position.y = 15 + Math.random() * 10;
        meshRef.current.position.x = (Math.random() - 0.5) * 20;
        meshRef.current.position.z = (Math.random() - 0.5) * 10 - 5;
    };

    useFrame((state, delta) => {
        if (!meshRef.current) return;
        meshRef.current.position.y -= speed * delta * 2;
        meshRef.current.rotation.x += rotSpeed.x * delta;
        meshRef.current.rotation.y += rotSpeed.y * delta;

        if (meshRef.current.position.y < -10) {
            reset();
        }
    });

    // Initial random placement
    useEffect(() => {
        if (meshRef.current) {
             meshRef.current.position.y = (Math.random() * 30) - 5;
             meshRef.current.position.x = (Math.random() - 0.5) * 20;
             meshRef.current.position.z = (Math.random() - 0.5) * 10 - 5;
        }
    }, []);

    const textures = useMemo(() => [1,2,3,4,5,6].map(n => getTexture(n, '#000000', '#00F0FF')), []);
    const materials = useMemo(() => textures.map(t => new THREE.MeshStandardMaterial({
        map: t,
        emissive: "#00F0FF",
        emissiveIntensity: 0.8,
        color: "#000000"
    })), [textures]);

    return (
        <group ref={meshRef}>
            <mesh>
                <boxGeometry args={[0.8, 0.8, 0.8]} />
                {materials.map((m, i) => <primitive object={m} attach={`material-${i}`} key={i} />)}
            </mesh>
        </group>
    );
};

const MovingGrid = () => {
    const gridRef = useRef<THREE.Group>(null);
    useFrame((state, delta) => {
        if (gridRef.current) {
            gridRef.current.position.z += delta * 2;
            if (gridRef.current.position.z > 2) gridRef.current.position.z = 0;
        }
    });

    return (
        <group ref={gridRef} position={[0, -5, 0]}>
             <gridHelper args={[60, 60, 0xBC13FE, 0x00F0FF]} position={[0, 0, 0]} />
             <gridHelper args={[60, 60, 0xBC13FE, 0x00F0FF]} position={[0, 0, -60]} />
        </group>
    );
};

const CitySilhouette = () => {
    return (
        <group position={[0, 0, -15]}>
            {/* Simple Box Buildings */}
            {Array.from({ length: 15 }).map((_, i) => {
                const height = 5 + Math.random() * 10;
                const x = (i - 7) * 3;
                return (
                    <mesh key={i} position={[x, height / 2 - 5, 0]}>
                        <boxGeometry args={[2, height, 2]} />
                        <meshBasicMaterial color="#000" />
                        <lineSegments>
                            <edgesGeometry args={[new THREE.BoxGeometry(2, height, 2)]} />
                            <lineBasicMaterial color="#00F0FF" opacity={0.3} transparent />
                        </lineSegments>
                    </mesh>
                );
            })}
        </group>
    );
};

const Menu3DScene = () => {
    return (
        <>
            <color attach="background" args={['#050510']} />
            
            {/* Lights */}
            <ambientLight intensity={0.5} />
            <pointLight position={[10, 10, 10]} intensity={1} color="#BC13FE" />
            <pointLight position={[-10, 5, -10]} intensity={2} color="#00F0FF" />
            
            {/* Objects */}
            <MovingGrid />
            <CitySilhouette />
            {Array.from({ length: 15 }).map((_, i) => <MenuFallingDie key={i} index={i} />)}
            <Stars radius={100} depth={50} count={5000} factor={4} saturation={0} fade speed={1} />
            
            {/* Post Processing */}
            <EffectComposer disableNormalPass>
                <Bloom luminanceThreshold={0.2} mipmapBlur intensity={1.5} radius={0.5} />
                <Vignette eskil={false} offset={0.1} darkness={1.1} />
            </EffectComposer>
        </>
    );
};

// --- UI COMPONENTS ---

const MenuButton = ({ label, onClick, color }: { label: string, onClick: () => void, color: 'cyan' | 'purple' }) => {
    const shadowClass = color === 'cyan' ? 'btn-glow-cyan' : 'btn-glow-purple';
    
    return (
        <button 
            onClick={onClick}
            className={`
                group relative w-full h-20 
                pointer-events-auto transition-transform active:scale-95
                flex items-center justify-center
            `}
        >
            {/* Shape Container with Clip Path */}
            <div className={`absolute inset-0 neon-btn-bg clip-tech-bracket ${shadowClass} transition-all duration-300 group-hover:brightness-125`}></div>
            
            {/* Inner Content */}
            <div className="relative z-10 flex items-center justify-between w-full px-8">
                 {/* Decorative Left Dots */}
                <div className="flex flex-col gap-1">
                    <div className={`w-1 h-1 ${color === 'cyan' ? 'bg-[#00F0FF]' : 'bg-[#BC13FE]'}`}></div>
                    <div className={`w-1 h-1 ${color === 'cyan' ? 'bg-[#00F0FF]' : 'bg-[#BC13FE]'} opacity-50`}></div>
                    <div className={`w-1 h-1 ${color === 'cyan' ? 'bg-[#00F0FF]' : 'bg-[#BC13FE]'} opacity-20`}></div>
                </div>

                <span className={`retro-block-text text-3xl text-white tracking-widest drop-shadow-md group-hover:scale-105 transition-transform`}>{label}</span>

                {/* Decorative Right Dots */}
                <div className="flex flex-col gap-1 items-end">
                    <div className={`w-1 h-1 ${color === 'cyan' ? 'bg-[#00F0FF]' : 'bg-[#BC13FE]'}`}></div>
                    <div className={`w-1 h-1 ${color === 'cyan' ? 'bg-[#00F0FF]' : 'bg-[#BC13FE]'} opacity-50`}></div>
                    <div className={`w-1 h-1 ${color === 'cyan' ? 'bg-[#00F0FF]' : 'bg-[#BC13FE]'} opacity-20`}></div>
                </div>
            </div>
        </button>
    );
};

const TopHud = ({ level, xp, coins }: { level: number, xp: number, coins: number }) => {
     const xpRequired = 100 + (level * 50);
     const xpPercent = Math.min((xp / xpRequired) * 100, 100);

     return (
        <div className="flex justify-between items-start w-full max-w-md px-2">
            {/* Level / XP Module */}
            <div className="flex items-center bg-black/80 border border-[#BC13FE] rounded-xl p-1 pr-4 gap-3 shadow-[0_0_10px_rgba(188,19,254,0.3)]">
                <div className="w-10 h-10 bg-[#BC13FE] rounded-lg flex items-center justify-center shadow-[0_0_10px_#BC13FE]">
                    <span className="retro-block-clean text-2xl">{level}</span>
                </div>
                <div className="flex flex-col w-32">
                     <div className="flex justify-between text-[10px] text-gray-400 font-[Chakra Petch] uppercase font-bold">
                        <span>XP</span>
                        <span>{xp} / {xpRequired}</span>
                     </div>
                     <div className="w-full h-1.5 bg-gray-900 rounded-full overflow-hidden mt-1">
                        <div className="h-full bg-gradient-to-r from-[#BC13FE] to-white shadow-[0_0_5px_#BC13FE]" style={{ width: `${xpPercent}%` }}></div>
                     </div>
                </div>
            </div>

            {/* Coins Module */}
            <div className="flex items-center bg-black/80 border border-[#FFE600] rounded-xl px-4 py-2 gap-2 shadow-[0_0_10px_rgba(255,230,0,0.3)]">
                <Coins className="w-5 h-5 text-[#FFE600] fill-[#FFE600]" />
                <span className="retro-block-sm text-2xl text-[#FFE600]">{coins}</span>
            </div>
        </div>
     );
}

const MainMenu = () => {
    const { startGame, openChapterSelect, coins, playerLevel, playerXp } = useGameStore();

    useEffect(() => {
        audioService.playMenuMusic();
        return () => audioService.stopMenuMusic();
    }, []);

    return (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-between py-8 pointer-events-none">
            
            {/* TOP HUD */}
            <div className="w-full flex justify-center pt-4 pointer-events-auto">
                <TopHud level={playerLevel} xp={playerXp} coins={coins} />
            </div>

            {/* CENTER TITLE & BUTTONS */}
            <div className="flex flex-col items-center gap-12 w-full max-w-sm pointer-events-auto">
                {/* 
                   3D CHROME TITLE (Pure CSS) 
                   Replaces the need for an image file while keeping the exact visual style.
                */}
                <div className="flex flex-col items-center transform scale-110 md:scale-150 mb-4">
                    <h1 className="chrome-text text-8xl leading-[0.75] tracking-tighter">DICE</h1>
                    <h1 className="chrome-text-purple text-8xl leading-[0.75] tracking-tighter translate-x-4">DROP</h1>
                </div>

                <div className="flex flex-col gap-6 w-full px-6">
                    <MenuButton label="CAMPAIGN" onClick={openChapterSelect} color="cyan" />
                    <MenuButton label="ENDLESS MODE" onClick={() => startGame('ENDLESS')} color="purple" />
                </div>
            </div>

            {/* FOOTER */}
            <div className="text-center pb-6">
                 <div className="h-px w-64 bg-gradient-to-r from-transparent via-gray-500 to-transparent mb-4 mx-auto opacity-50"></div>
                 <p className="text-gray-400 text-[10px] font-bold tracking-[0.4em] uppercase font-[Chakra Petch] shadow-black drop-shadow-md">
                    INSPIRED BY A PS1 CLASSIC
                 </p>
            </div>
        </div>
    );
};

// ... [Existing WorldPanel, ChapterSelectUI, LevelBriefing, TutorialOverlay, LevelUpModal, QuestTracker, FrostOverlay, FreezeButton, UIOverlay components - KEEP AS IS]
// For brevity, I am not repeating the huge blocks of code for these components as they don't change logic, 
// but in a real file write they must be present. I will assume they are preserved.

// Use React.FC to fix the TypeScript error where 'key' property is not recognized in the props definition
const WorldPanel: React.FC<{ world: any, onSelect: (levelId: number) => void }> = ({ world, onSelect }) => {
    const isUnlocked = world.levels[0].unlocked;
    const completedLevels = world.levels.filter((l: any) => l.stars > 0).length;
    const progress = (completedLevels / world.levels.length) * 100;
    const totalStars = world.levels.reduce((sum: number, l: any) => sum + l.stars, 0);

    return (
        <div className={`relative w-full overflow-hidden rounded-xl border transition-all duration-300 ${
            isUnlocked 
                ? 'bg-black/40 border-[#00F0FF]/30 hover:bg-[#00F0FF]/10 hover:border-[#00F0FF]' 
                : 'bg-black/40 border-white/5 opacity-60 grayscale'
        }`}>
            <div className="p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                        <h3 className="retro-block-text text-3xl">{world.name}</h3>
                        {!isUnlocked && <Lock className="w-5 h-5 text-gray-500" />}
                    </div>
                    <p className="text-gray-400 text-sm mb-6 max-w-md font-[Chakra Petch]">{world.description}</p>
                    
                    <div className="flex flex-wrap items-center gap-6">
                        <div className="flex-1 min-w-[150px]">
                            <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-2 font-[Chakra Petch]">
                                <span>Progress</span>
                                <span>{completedLevels} / {world.levels.length}</span>
                            </div>
                            <div className="w-full h-2 bg-black/60 rounded-full overflow-hidden border border-white/5">
                                <div 
                                    className="h-full bg-[#00F0FF] transition-all duration-1000 shadow-[0_0_10px_#00F0FF]" 
                                    style={{ width: `${progress}%` }}
                                />
                            </div>
                        </div>
                        <div className="flex items-center gap-4">
                            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[#FFE600]/10 rounded-xl border border-[#FFE600]/20">
                                <Star className="w-4 h-4 text-[#FFE600] fill-[#FFE600]" />
                                <span className="retro-block-sm text-[#FFE600] text-lg">{totalStars}</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="flex gap-2">
                    {world.levels.map((level: any) => (
                        <button
                            key={level.id}
                            disabled={!level.unlocked}
                            onClick={() => onSelect(level.id)}
                            className={`w-12 h-12 rounded-lg flex items-center justify-center font-bold text-lg transition-all ${
                                level.unlocked 
                                    ? level.stars > 0 
                                        ? 'bg-[#00F0FF] text-black shadow-[0_0_15px_#00F0FF] hover:scale-110 active:scale-95'
                                        : 'bg-white/5 text-white hover:bg-white/20 hover:scale-110 active:scale-95 border border-white/10'
                                    : 'bg-black/20 text-gray-600 border border-white/5 cursor-not-allowed'
                            }`}
                        >
                            {level.stars > 0 ? (
                                <div className="flex flex-col items-center">
                                    <span className="retro-block-clean text-xl">{level.id}</span>
                                    <div className="flex gap-0.5 mt-[-2px]">
                                        {Array.from({ length: level.stars }).map((_, i) => (
                                            <div key={i} className="w-1 h-1 bg-black rounded-full" />
                                        ))}
                                    </div>
                                </div>
                            ) : (
                                <span className="retro-block-sm text-xl">{level.id}</span>
                            )}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
};

const ChapterSelectUI = () => {
    const { worlds, exitToMenu, startGame } = useGameStore();

    return (
        <div className="absolute inset-0 z-50 bg-[#050510] flex flex-col pointer-events-auto animate-in fade-in duration-300">
            <div className="absolute inset-0 opacity-20 pointer-events-none">
                <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-[#00F0FF] rounded-full blur-[150px]" />
                <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-[#BC13FE] rounded-full blur-[150px]" />
            </div>

            <header className="relative z-10 p-6 flex items-center justify-between border-b border-white/5 bg-black/40 backdrop-blur-xl">
                <button 
                    onClick={exitToMenu}
                    className="p-3 bg-white/5 hover:bg-white/10 rounded-xl transition-all border border-white/10 flex items-center gap-2 group"
                >
                    <ChevronLeft className="w-5 h-5 text-gray-400 group-hover:text-white transition-colors" />
                    <span className="retro-block-sm text-gray-400 group-hover:text-white text-lg pr-2">Back</span>
                </button>
                <div className="text-center">
                    <h2 className="retro-block-text text-5xl">Campaign</h2>
                    <p className="text-[#00F0FF] text-[10px] font-bold tracking-[0.3em] uppercase opacity-80 font-[Chakra Petch]">Select Chapter</p>
                </div>
                <div className="w-16 h-1 bg-transparent" /> {/* Spacer */}
            </header>

            <main className="relative z-10 flex-1 overflow-y-auto p-6 md:p-12">
                <div className="max-w-4xl mx-auto flex flex-col gap-6 pb-12">
                    {worlds.map(world => (
                        <WorldPanel 
                            key={world.id} 
                            world={world} 
                            onSelect={(levelId) => startGame('CAMPAIGN', world.id, levelId)} 
                        />
                    ))}
                </div>
            </main>
        </div>
    );
};

const LevelBriefing = () => {
    const { currentLevel, currentWorldId, closeBriefing, cancelBriefing, briefingStep, advanceBriefingStep } = useGameStore();
    
    // Use Shared Logic
    const { target, unique } = getLevelTargets(currentWorldId, currentLevel);

    return (
        <div className="absolute inset-0 flex items-center justify-center bg-black/90 backdrop-blur-xl z-[100] p-6 pointer-events-auto">
             <div className="relative bg-[#0b0b15] border border-[#00F0FF]/30 rounded-[30px] p-8 max-w-sm w-full shadow-[0_0_50px_rgba(0,240,255,0.2)] animate-in zoom-in-95 duration-300">
                <button 
                    onClick={cancelBriefing}
                    className="absolute top-6 right-6 p-2 bg-white/5 hover:bg-white/10 text-gray-500 hover:text-white rounded-full transition-all active:scale-90"
                >
                    <X className="w-5 h-5" />
                </button>

                <div className="text-center mb-10">
                    <Award className="w-16 h-16 text-[#FFE600] mx-auto mb-4 drop-shadow-[0_0_15px_#FFE600]" />
                    <h2 className="retro-block-text text-6xl mb-2">LEVEL {currentLevel}</h2>
                    <p className="retro-block-sm text-gray-500 text-xl">Mission Briefing</p>
                </div>
                <div className="space-y-6 mb-12">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-[#00F0FF]/10 rounded-xl flex items-center justify-center border border-[#00F0FF]/20"><Target className="w-6 h-6 text-[#00F0FF]" /></div>
                        <div><p className="retro-block-sm text-white text-xl">Clear {target} dice</p><p className="text-gray-500 text-[10px] uppercase font-bold tracking-wider font-[Chakra Petch]">Primary Objective</p></div>
                    </div>
                     {(currentLevel > 1 || currentWorldId > 1) && (
                        <>
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-[#FF003C]/10 rounded-xl flex items-center justify-center border border-[#FF003C]/20"><Heart className="w-6 h-6 text-[#FF003C]" /></div>
                                <div><p className="retro-block-sm text-white text-xl">No lives lost</p><p className="text-[#FFE600]/80 text-[10px] uppercase font-bold tracking-wider font-[Chakra Petch]">Star Bonus</p></div>
                            </div>
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-[#39FF14]/10 rounded-xl flex items-center justify-center border border-[#39FF14]/20"><Repeat className="w-6 h-6 text-[#39FF14]" /></div>
                                <div><p className="retro-block-sm text-white text-xl">Use {unique} type{unique > 1 ? 's' : ''}</p><p className="text-[#FFE600]/80 text-[10px] uppercase font-bold tracking-wider font-[Chakra Petch]">Star Bonus</p></div>
                            </div>
                        </>
                    )}
                     {currentWorldId === 1 && currentLevel === 1 && (
                         <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-[#39FF14]/10 rounded-xl flex items-center justify-center border border-[#39FF14]/20"><Info className="w-6 h-6 text-[#39FF14]" /></div>
                            <div><p className="retro-block-sm text-white text-xl">Tutorial</p><p className="text-[#FFE600]/80 text-[10px] uppercase font-bold tracking-wider font-[Chakra Petch]">Learn to play</p></div>
                        </div>
                    )}
                </div>
                <button onClick={closeBriefing} className="w-full bg-[#00F0FF] hover:bg-[#00F0FF]/80 text-black py-5 rounded-2xl shadow-[0_0_20px_#00F0FF] transition-all">
                    <span className="retro-block-clean text-3xl">START MISSION</span>
                </button>
            </div>
        </div>
    );
};

const TutorialOverlay = () => {
    const { tutorialMessage, dismissTutorialMessage } = useGameStore();
    if (!tutorialMessage) return null;
    return (
        <div className="absolute inset-0 flex items-center justify-center z-[150] pointer-events-auto bg-black/40 backdrop-blur-sm animate-in fade-in duration-300">
            <div className="bg-[#0b0b15] border border-[#00F0FF] rounded-3xl p-8 max-w-sm w-full shadow-[0_0_50px_#00F0FF] transform animate-in zoom-in-95 duration-200">
                <div className="flex flex-col items-center text-center">
                    <div className="w-12 h-12 bg-[#00F0FF]/20 rounded-full flex items-center justify-center mb-4 ring-2 ring-[#00F0FF]"><Info className="w-6 h-6 text-[#00F0FF]" /></div>
                    <p className="retro-block-sm text-white text-2xl mb-8 leading-relaxed">{tutorialMessage}</p>
                    <button onClick={dismissTutorialMessage} className="w-full bg-[#00F0FF] hover:bg-[#00F0FF]/80 text-black py-4 rounded-xl shadow-lg transition-transform active:scale-95"><span className="retro-block-clean text-2xl">ACKNOWLEDGE</span></button>
                </div>
            </div>
        </div>
    );
};

const LevelUpModal = () => {
    const { showLevelUpModal, dismissLevelUp, playerLevel, levelUpRewardCoins } = useGameStore();
    if (!showLevelUpModal) return null;
    return (
        <div className="absolute inset-0 flex items-center justify-center z-[200] pointer-events-auto bg-black/80 backdrop-blur-md animate-in fade-in duration-300">
             <div className="bg-[#0b0b15] border border-[#BC13FE] rounded-[40px] p-10 max-w-md w-full shadow-[0_0_100px_rgba(188,19,254,0.4)] transform animate-in zoom-in-95 duration-300 flex flex-col items-center text-center relative overflow-hidden">
                <div className="absolute inset-0 bg-[conic-gradient(from_0deg_at_50%_50%,transparent_0deg,rgba(188,19,254,0.1)_30deg,transparent_60deg)] animate-[spin_4s_linear_infinite]" />
                <div className="relative z-10 flex flex-col items-center">
                    <div className="w-24 h-24 bg-gradient-to-br from-[#BC13FE] to-[#8a0fb8] rounded-2xl flex items-center justify-center mb-6 shadow-[0_0_30px_#BC13FE] rotate-3"><span className="retro-block-text text-6xl">{playerLevel}</span></div>
                    <h2 className="retro-block-text text-6xl mb-2 text-[#BC13FE]">LEVEL UP!</h2>
                    <p className="retro-block-sm text-white text-xl mb-10">System Upgrade Complete</p>
                    <div className="bg-white/5 border border-white/10 rounded-2xl p-6 w-full mb-8 flex flex-col items-center gap-2">
                        <span className="text-gray-400 text-xs font-bold uppercase tracking-widest font-[Chakra Petch]">Rewards</span>
                        <div className="flex items-center gap-3"><Coins className="w-8 h-8 text-[#FFE600] fill-[#FFE600]" /><span className="retro-block-sm text-4xl text-[#FFE600]">+{levelUpRewardCoins}</span></div>
                    </div>
                    <button onClick={dismissLevelUp} className="w-full bg-[#BC13FE] hover:bg-[#BC13FE]/80 text-white py-4 rounded-xl shadow-[0_0_20px_#BC13FE] transition-transform active:scale-95"><span className="retro-block-clean text-2xl text-white">CONTINUE</span></button>
                </div>
            </div>
        </div>
    );
};

const QuestTracker = () => {
    const { diceClearedCount, currentLevel, currentWorldId, lives, livesLostInLevel, matchedValues, tutorialActive } = useGameStore();
     
    // Use Shared Logic
    const { target: targetGoal, unique: uniqueTarget } = getLevelTargets(currentWorldId, currentLevel);

    const dicePercent = Math.min((diceClearedCount / targetGoal) * 100, 100);
    const livesPercent = (lives / 3) * 100;
    const varietyPercent = Math.min((matchedValues.size / uniqueTarget) * 100, 100);
    const isVarietyDone = matchedValues.size >= uniqueTarget;
     if (tutorialActive) {
        return (
            <div className="bg-black/80 backdrop-blur-md p-4 rounded-xl border border-[#00F0FF]/30 shadow-lg flex flex-col gap-3 min-w-[200px] animate-in slide-in-from-left duration-500">
                <div className="flex items-center gap-3"><Dices className="w-5 h-5 text-[#00F0FF]" /><div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden"><div className="h-full bg-[#00F0FF] transition-all duration-500 shadow-[0_0_10px_#00F0FF]" style={{ width: `${dicePercent}%` }} /></div><span className="retro-block-sm text-lg text-white/90 min-w-[35px] text-right">{diceClearedCount}/{targetGoal}</span></div>
                <div className="retro-block-sm text-sm text-center text-gray-400">Tutorial Mode</div>
            </div>
        );
    }
    return (
        <div className="bg-black/80 backdrop-blur-md p-4 rounded-xl border border-[#00F0FF]/30 shadow-lg flex flex-col gap-3 min-w-[200px] animate-in slide-in-from-left duration-500">
            <div className="flex items-center gap-3"><Dices className="w-5 h-5 text-[#00F0FF]" /><div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden"><div className="h-full bg-[#00F0FF] transition-all duration-500 shadow-[0_0_10px_#00F0FF]" style={{ width: `${dicePercent}%` }} /></div><span className="retro-block-sm text-lg text-white/90 min-w-[35px] text-right">{diceClearedCount}/{targetGoal}</span></div>
            <div className="flex items-center gap-3"><Heart className={`w-5 h-5 ${livesLostInLevel ? 'text-gray-600' : 'text-[#FF003C] fill-[#FF003C]'}`} /><div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden"><div className={`h-full transition-all duration-500 ${livesLostInLevel ? 'bg-gray-600' : 'bg-[#FF003C] shadow-[0_0_10px_#FF003C]'}`} style={{ width: `${livesPercent}%` }} /></div><span className={`retro-block-sm text-lg min-w-[35px] text-right ${livesLostInLevel ? 'text-gray-500' : 'text-white/90'}`}>{lives}/3</span></div>
            <div className="flex items-center gap-3"><Repeat className={`w-5 h-5 ${isVarietyDone ? 'text-[#39FF14]' : 'text-emerald-800'}`} /><div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden"><div className={`h-full transition-all duration-500 ${isVarietyDone ? 'bg-[#39FF14] shadow-[0_0_10px_#39FF14]' : 'bg-emerald-900'}`} style={{ width: `${varietyPercent}%` }} /></div><div className="flex items-center justify-end min-w-[35px] gap-0.5"><span className={`retro-block-sm text-lg ${isVarietyDone ? 'text-[#39FF14]' : 'text-white/90'}`}>{matchedValues.size}/{uniqueTarget}</span>{isVarietyDone && <Check className="w-3 h-3 text-[#39FF14]" />}</div></div>
        </div>
    );
};

const FrostOverlay = () => {
    const { isFrozen, freezeEndTime, gameTime } = useGameStore();
    if (!isFrozen) return null;

    const timeLeft = Math.max(0, freezeEndTime - gameTime);
    const seconds = Math.ceil(timeLeft / 1000);
    const percentage = (timeLeft / FREEZE_DURATION) * 100;
    const radius = 45; const circumference = 2 * Math.PI * radius;
    const strokeDashoffset = circumference - (circumference * percentage) / 100;

    return (
        <div className="fixed inset-0 pointer-events-none z-[80] flex flex-col items-center pt-32 font-[Chakra Petch]">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_30%,rgba(0,240,255,0.1)_80%,rgba(0,240,255,0.2)_100%)] animate-in fade-in duration-1000"></div>
            <div className="absolute inset-0 border-[2px] border-[#00F0FF]/30 blur-sm opacity-50"></div>
            <div className="mb-8 retro-block-sm text-2xl text-[#00F0FF] animate-pulse drop-shadow-[0_0_10px_#00F0FF]">SYSTEM FROZEN</div>
            <div className="relative w-32 h-32 animate-in slide-in-from-top-4 duration-300">
                <svg className="absolute inset-0 w-full h-full transform -rotate-90 drop-shadow-[0_0_15px_#00F0FF]" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet">
                     <circle cx="50" cy="50" r={radius} stroke="rgba(0, 240, 255, 0.1)" strokeWidth="6" fill="transparent" />
                    <circle cx="50" cy="50" r={radius} stroke="#00F0FF" strokeWidth="6" fill="transparent" strokeDasharray={circumference} strokeDashoffset={strokeDashoffset} className="transition-[stroke-dashoffset] duration-100 ease-linear" strokeLinecap="round" />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center"><span className="text-6xl retro-block-text" style={{ lineHeight: 1 }}>{seconds}</span></div>
                <div className="absolute -inset-4 border-2 border-dashed border-[#00F0FF]/30 rounded-full animate-[spin_10s_linear_infinite]"></div>
            </div>
        </div>
    );
};

const FreezeButton = () => {
    const { activateFreeze, freezeCooldownEnd, isFrozen, gameOver, levelComplete, isPaused, coins, gameTime } = useGameStore();
    
    // Calculate progress based on logical game time from store
    let cooldownProgress = 100;
    if (gameTime < freezeCooldownEnd) {
         const remaining = freezeCooldownEnd - gameTime;
         cooldownProgress = 100 - (remaining / FREEZE_COOLDOWN) * 100;
    }

    const isTimerReady = cooldownProgress >= 100;
    const canAffordSkip = coins >= FREEZE_COST;
    const isReadyToUse = !isFrozen && (isTimerReady || canAffordSkip);
    const isDisabled = gameOver || levelComplete || isPaused;
    
    if (isDisabled) return null;
    return (
        <div className="flex flex-col items-center gap-2">
            <button onClick={activateFreeze} disabled={!isReadyToUse} className={`group relative w-16 h-16 rounded-full flex items-center justify-center border-2 transition-all duration-300 pointer-events-auto ${isReadyToUse ? 'bg-[#00F0FF]/20 border-[#00F0FF] shadow-[0_0_20px_#00F0FF] hover:scale-110 hover:bg-[#00F0FF]/40 active:scale-95' : isFrozen ? 'bg-[#00F0FF] border-white shadow-[0_0_30px_#00F0FF] scale-105' : 'bg-black/60 border-gray-600 opacity-70 cursor-not-allowed'}`}>
                {!isTimerReady && !isFrozen && (<div className="absolute inset-0 bg-[#00F0FF]/30 rounded-full origin-bottom transition-all duration-100 ease-linear" style={{ height: `${cooldownProgress}%`, bottom: 0, top: 'auto' }} />)}
                <Snowflake className={`w-8 h-8 relative z-10 transition-all duration-500 ${isReadyToUse ? 'text-[#00F0FF] group-hover:text-white' : 'text-gray-400'} ${isFrozen ? 'animate-[spin_3s_linear_infinite] text-white' : ''}`} />
                {isReadyToUse && (<div className="absolute -top-1 -right-1 w-3 h-3 bg-white rounded-full shadow-[0_0_10px_#00F0FF] animate-ping" />)}
            </button>
            {!isFrozen && (isTimerReady ? (<div className="text-[10px] font-bold bg-[#00F0FF]/20 text-[#00F0FF] px-2 py-0.5 rounded-full uppercase tracking-widest shadow-[0_0_5px_#00F0FF] font-[Chakra Petch]">READY</div>) : (<div className={`text-[10px] font-bold bg-black/60 px-2 py-0.5 rounded-full flex items-center gap-1 ${canAffordSkip ? 'text-[#FFE600]' : 'text-red-500'} font-[Chakra Petch]`}><Coins className="w-3 h-3" />{FREEZE_COST}</div>))}
             {isFrozen && (<div className="text-[10px] font-bold text-[#00F0FF] uppercase tracking-widest animate-pulse font-[Chakra Petch]">ACTIVE</div>)}
        </div>
    );
};

const UIOverlay = () => {
    const { score, lives, gameOver, levelComplete, isPaused, showBriefing, restart, togglePause, resumeGame, exitToMenu, nextLevel, gameMode, currentLevel, currentWorldId, diceClearedCount, starsEarned, matchedValues, livesLostInLevel, tutorialMessage, coins, coinsEarnedInLevel, xpGainedInSession, combo } = useGameStore();
    
    // Retrieve Actual Targets from Source of Truth
    const { target, unique } = getLevelTargets(currentWorldId, currentLevel);
    const isVarietyDone = matchedValues.size >= unique;

    return (
        <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-6 z-10 overflow-hidden">
            <div className="flex justify-between items-start" style={{ zIndex: 10 }}>
                <div className="pointer-events-auto flex flex-col gap-2">
                    {gameMode === 'ENDLESS' ? (
                        <div className="bg-black/60 backdrop-blur-md p-3 px-5 w-fit rounded-xl border border-[#FFE600]/50 text-white flex items-center gap-2 shadow-[0_0_15px_rgba(255,230,0,0.3)]">
                            <Trophy className="w-5 h-5 text-[#FFE600]" />
                            <span className="retro-block-sm text-2xl">{score.toLocaleString()}</span>
                        </div>
                    ) : (!showBriefing && !gameOver && !levelComplete && <QuestTracker />)}
                    
                    {!showBriefing && !gameOver && !levelComplete && (
                        <div className="bg-black/40 backdrop-blur-md px-4 py-2 w-fit rounded-xl border border-white/5 text-white flex items-center gap-2">
                            <Coins className="w-4 h-4 text-[#FFE600]" />
                            <span className="retro-block-sm text-lg">{coins.toLocaleString()}</span>
                        </div>
                    )}
                </div>
                <div className="flex items-center gap-3 pointer-events-auto">
                    {gameMode === 'ENDLESS' && !showBriefing && (
                        <div className="flex gap-2 bg-black/40 backdrop-blur-md p-3 rounded-xl border border-white/5 items-center shadow-lg">
                            {[0, 1, 2].map((i) => (<Heart key={i} className={`w-5 h-5 transition-all duration-300 ${i < lives ? 'text-[#FF003C] fill-[#FF003C] drop-shadow-[0_0_5px_#FF003C]' : 'text-gray-800'}`} />))}
                        </div>
                    )}
                    {!gameOver && !levelComplete && !showBriefing && !tutorialMessage && (
                        <button onClick={togglePause} className="bg-black/40 hover:bg-white/10 p-3 rounded-xl transition-all active:scale-90 backdrop-blur-md border border-white/5 shadow-lg"><Pause className="w-5 h-5 text-white" /></button>
                    )}
                </div>
            </div>

            <FrostOverlay />
            <LevelUpModal />

            <div className="absolute top-6 right-6 flex flex-col items-end gap-2 pointer-events-none">
                 {!gameMode && <div className="bg-black/60 backdrop-blur-md px-6 py-3 rounded-2xl border border-[#00F0FF]/30 shadow-[0_0_15px_rgba(0,240,255,0.2)]">
                        <span className="retro-block-text text-5xl block text-right">{score.toLocaleString()}</span>
                        <span className="retro-block-sm text-sm text-[#00F0FF] block text-right">Score</span>
                    </div>}
                     {combo > 1 && (
                        <div className="animate-in slide-in-from-right duration-300">
                             <div className="bg-[#FFE600] text-black px-4 py-1 rounded-full border-2 border-black shadow-[4px_4px_0px_#000] rotate-[-5deg]">
                                <span className="retro-block-sm text-black text-xl">{combo}x COMBO!</span>
                            </div>
                        </div>
                    )}
            </div>

            {gameMode === 'ENDLESS' && !gameOver && !isPaused && !showBriefing && (
                <div className="absolute bottom-6 left-1/2 transform -translate-x-1/2 pointer-events-none z-20">
                     <FreezeButton />
                </div>
            )}

            {showBriefing && <LevelBriefing />}
            <TutorialOverlay />

            {isPaused && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/85 backdrop-blur-md pointer-events-auto" style={{ zIndex: 110 }}>
                    <div className="bg-[#0b0b15]/90 p-10 rounded-3xl border border-[#00F0FF]/30 text-center max-w-sm w-full mx-4 shadow-[0_0_50px_rgba(0,240,255,0.2)]">
                        <Pause className="w-16 h-16 text-[#00F0FF] mx-auto mb-8 drop-shadow-[0_0_10px_#00F0FF]" />
                        <h2 className="retro-block-text text-6xl mb-8">PAUSED</h2>
                        <div className="flex flex-col gap-4">
                            <button onClick={resumeGame} className="w-full bg-[#00F0FF] text-black py-4 rounded-xl flex items-center justify-center gap-2 shadow-[0_0_15px_#00F0FF] hover:bg-[#00F0FF]/80"><Play className="w-5 h-5 fill-current" /> <span className="retro-block-clean text-3xl">RESUME</span></button>
                            <button onClick={restart} className="w-full bg-white/5 border border-white/10 text-white/70 py-3 rounded-xl hover:bg-white/10 hover:text-white"><span className="retro-block-sm text-xl">RESTART</span></button>
                            <button onClick={exitToMenu} className="w-full text-gray-500 py-3 hover:text-white"><span className="retro-block-sm text-lg">EXIT TO MENU</span></button>
                        </div>
                    </div>
                </div>
            )}

            {gameOver && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/85 backdrop-blur-md pointer-events-auto" style={{ zIndex: 120 }}>
                    <div className="bg-[#0b0b15] p-10 rounded-3xl border border-[#FF003C]/40 text-center max-w-sm w-full mx-4 shadow-[0_0_50px_rgba(255,0,60,0.3)]">
                        <AlertTriangle className="w-20 h-20 text-[#FF003C] mx-auto mb-6 drop-shadow-[0_0_20px_#FF003C]" />
                        <h2 className="retro-block-text text-6xl mb-2 text-[#FF003C]">GAME OVER</h2>
                        <div className="flex justify-center items-center gap-4 mb-6">
                            {gameMode === 'ENDLESS' && (<div className="flex items-center gap-2 bg-white/5 py-2 px-4 rounded-xl"><Coins className="w-6 h-6 text-[#FFE600]" /><span className="retro-block-sm text-xl text-[#FFE600]">+{coinsEarnedInLevel}</span></div>)}
                            <div className="flex items-center gap-2 bg-white/5 py-2 px-4 rounded-xl border border-[#BC13FE]/30"><span className="retro-block-sm text-xl text-[#BC13FE]">XP</span><span className="retro-block-sm text-xl text-white">+{xpGainedInSession}</span></div>
                        </div>
                        <div className="flex flex-col gap-4 mt-8">
                            <button onClick={restart} className="w-full bg-gradient-to-r from-[#FF003C] to-red-900 text-white py-4 rounded-xl shadow-[0_0_15px_#FF003C]"><span className="retro-block-sm text-xl">REBOOT SYSTEM</span></button>
                            <button onClick={exitToMenu} className="w-full text-gray-500 py-3 hover:text-white"><span className="retro-block-sm text-lg">EXIT TO MENU</span></button>
                        </div>
                    </div>
                </div>
            )}

            {levelComplete && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/85 backdrop-blur-md pointer-events-auto" style={{ zIndex: 130 }}>
                    <div className="bg-[#0b0b15] p-10 rounded-[40px] border border-[#FFE600]/40 text-center max-md w-full mx-4 shadow-[0_0_50px_rgba(255,230,0,0.3)] animate-in zoom-in-95 duration-500">
                        <CheckCircle2 className="w-24 h-24 text-[#39FF14] mx-auto mb-4 drop-shadow-[0_0_20px_#39FF14]" />
                        <h2 className="retro-block-text text-7xl mb-1 text-white">VICTORY!</h2>
                        <p className="retro-block-sm text-[#FFE600] text-xl mb-8">LEVEL {currentLevel} COMPLETE</p>
                        <div className="flex justify-center gap-4 mb-6">
                            {[1, 2, 3].map((starIdx) => (<Star key={starIdx} className={`w-12 h-12 ${starIdx <= starsEarned ? 'text-[#FFE600] fill-[#FFE600] drop-shadow-[0_0_15px_rgba(255,230,0,0.8)]' : 'text-gray-800'}`} />))}
                        </div>
                         <div className="flex justify-center items-center gap-3 mb-8">
                            <div className="flex items-center gap-2 bg-[#FFE600]/10 py-3 px-5 rounded-2xl border border-[#FFE600]/20"><Coins className="w-6 h-6 text-[#FFE600]" /><span className="retro-block-sm text-2xl text-[#FFE600]">+{coinsEarnedInLevel}</span></div>
                             <div className="flex items-center gap-2 bg-[#BC13FE]/10 py-3 px-5 rounded-2xl border border-[#BC13FE]/20"><span className="retro-block-sm text-xl text-[#BC13FE]">XP</span><span className="retro-block-sm text-2xl text-white">+{xpGainedInSession}</span></div>
                        </div>
                        <div className="text-left bg-white/5 rounded-2xl p-6 mb-8 border border-white/10 space-y-3">
                            <div className="flex items-center justify-between"><span className="retro-block-sm text-gray-400 text-sm">Clear {target} Dice</span><CheckCircle2 className="w-4 h-4 text-[#39FF14]" /></div>
                            
                            {(currentLevel > 1 || currentWorldId > 1) && (
                                <>
                                    <div className="flex items-center justify-between">
                                        <span className="retro-block-sm text-gray-400 text-sm">No lives lost</span>
                                        {livesLostInLevel ? <X className="w-4 h-4 text-red-500" /> : <CheckCircle2 className="w-4 h-4 text-[#39FF14]" />}
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <span className="retro-block-sm text-gray-400 text-sm">Use {unique} types</span>
                                        {isVarietyDone ? <CheckCircle2 className="w-4 h-4 text-[#39FF14]" /> : <X className="w-4 h-4 text-gray-600" />}
                                    </div>
                                </>
                            )}
                        </div>
                        <button onClick={nextLevel} className="w-full bg-gradient-to-r from-[#FFE600] to-orange-600 text-black py-5 rounded-2xl shadow-[0_0_20px_#FFE600]"><span className="retro-block-clean text-3xl text-black">CONTINUE</span></button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default function App() {
  const currentScreen = useGameStore(state => state.screen);

  return (
    <div className="w-full h-full relative bg-[#050510]">
        {currentScreen === 'MENU' ? (
             <>
                 <Canvas shadows dpr={[1, 2]} camera={{ position: [0, 5, 10], fov: 60 }}>
                     <Menu3DScene />
                 </Canvas>
                 <MainMenu />
             </>
        ) : (
            <>
              {currentScreen === 'GAME' && (
                <div className="absolute inset-0 z-0">
                    <Canvas shadows dpr={[1, 2]}>
                        <GameScene />
                    </Canvas>
                </div>
              )}
              <div className="relative z-10 w-full h-full pointer-events-none">
                {currentScreen === 'CHAPTER_SELECT' && <ChapterSelectUI />}
                {currentScreen === 'GAME' && <UIOverlay />}
              </div>
            </>
        )}
    </div>
  );
}
