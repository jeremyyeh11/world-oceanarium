import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { FishBatches } from './fishBatches'

// Stands after a tank's fish and draws their schools (fishBatches.js).
export default function FishBatchLayer() {
  const schools = useMemo(() => new FishBatches(), [])
  useEffect(() => () => schools.dispose(), [schools])
  useFrame(({ camera }) => {
    schools.camera = camera
    schools.stale = true
  })
  return <primitive object={schools} />
}
