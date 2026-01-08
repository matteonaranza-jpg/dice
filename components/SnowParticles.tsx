
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GRID_ROWS, GRID_COLS } from '../types';

export const SnowParticles: React.FC = () => {
    const count = 300;
    const meshRef = useRef<THREE.Points>(null);

    const particles = useMemo(() => {
        const positions = new Float32Array(count * 3);
        const speeds = new Float32Array(count);
        
        for (let i = 0; i < count; i++) {
            positions[i * 3] = (Math.random() - 0.5) * GRID_ROWS * 2; // x
            positions[i * 3 + 1] = Math.random() * 20; // y
            positions[i * 3 + 2] = (Math.random() - 0.5) * GRID_COLS * 2; // z
            speeds[i] = 1 + Math.random() * 3;
        }
        return { positions, speeds };
    }, []);

    useFrame((state, delta) => {
        if (!meshRef.current) return;
        
        const positions = meshRef.current.geometry.attributes.position.array as Float32Array;
        
        for (let i = 0; i < count; i++) {
            // Move down
            positions[i * 3 + 1] -= particles.speeds[i] * delta;

            // Reset to top if below ground
            if (positions[i * 3 + 1] < -1) {
                positions[i * 3 + 1] = 20;
                positions[i * 3] = (Math.random() - 0.5) * GRID_ROWS * 2;
                positions[i * 3 + 2] = (Math.random() - 0.5) * GRID_COLS * 2;
            }
        }
        meshRef.current.geometry.attributes.position.needsUpdate = true;
    });

    return (
        <points ref={meshRef}>
            <bufferGeometry>
                <bufferAttribute
                    attach="attributes-position"
                    count={count}
                    array={particles.positions}
                    itemSize={3}
                />
            </bufferGeometry>
            <pointsMaterial
                size={0.15}
                color="#e0f7fa"
                transparent
                opacity={0.8}
                sizeAttenuation
                blending={THREE.AdditiveBlending}
                depthWrite={false}
            />
        </points>
    );
};
