import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import SearchControl from './components/SearchControl'
import LandingGate from './components/LandingGate'
import EnvironmentSelector from './components/EnvironmentSelector'
import EnvironmentLoader from './components/EnvironmentLoader'
import LoadErrorBoundary from './components/LoadErrorBoundary'
import SourcesModal from './components/SourcesModal'
import ChangelogModal from './components/ChangelogModal'
import { BIOMES, TANKS } from './data/species'
import { creaturesForTank } from './utils/speciesLookup'
import { environmentProgress } from './utils/environmentProgress'
import { useCreatures } from './hooks/useCreatures'
import { useEnvironmentNavigation } from './hooks/useEnvironmentLoading'
import { useMediaQuery } from './hooks/useMediaQuery'
import { triggerUiClickSound, useOceanAudio } from './hooks/useOceanAudio'
import { DEBUG_TOGGLE_EVENT } from './utils/debugIdentifiers'
import { APP_VERSION_LABEL, APP_VERSION_SHORT_LABEL } from './version'

// The renderer and everything 3D come in files of their own, so the landing screen shows without
// waiting for them. The tank's starts downloading at once, then the small one the Atlas adds.
const loadTankView = () => import('./components/TankView')
const loadAtlas = () => import('./components/EncyclopediaPage')
const TankView = lazy(loadTankView)
const EncyclopediaPage = lazy(loadAtlas)
loadTankView().then(loadAtlas).catch(() => {})

const BIOME_BY_ID = new Map(BIOMES.map(biome => [biome.id, biome]))
const DEBUG_TAP_WINDOW_MS = 1200
const DEBUG_REQUIRED_TAPS = 3
// A lone tap on the version label opens the changelog, but only once no second tap
// follows within this window, so the triple tap that toggles debug never opens it.
const CHANGELOG_TAP_DELAY_MS = 320
const AUDIO_BOOT_START_DELAYS_MS = [0, 60, 180, 500, 1200, 2500]
const AUDIO_FOREGROUND_RESUME_DELAYS_MS = [0, 120, 500, 1200]
const AUDIO_SESSION_RECOVERY_MS = 2500
const SCREENSHOT_EXIT_HOLD_MS = 900
const SCREENSHOT_EXIT_MOVE_TOLERANCE = 12

function fullscreenElement() {
  return document.fullscreenElement ?? document.webkitFullscreenElement ?? null
}

function requestAppFullscreen() {
  const target = document.documentElement
  const request = target.requestFullscreen ?? target.webkitRequestFullscreen
  if (!request) return Promise.resolve(false)
  return Promise.resolve(request.call(target)).then(() => true)
}

function exitAppFullscreen() {
  const exit = document.exitFullscreen ?? document.webkitExitFullscreen
  if (!exit) return Promise.resolve(false)
  return Promise.resolve(exit.call(document)).then(() => true)
}

function createTankVisitSeed() {
  if (globalThis.crypto?.getRandomValues) {
    const values = new Uint32Array(1)
    globalThis.crypto.getRandomValues(values)
    return values[0]
  }

  return Math.floor(Math.random() * 0xFFFFFFFF) >>> 0
}

export default function App() {
  // Most likely next tank first (EnvironmentSelector, utils/attentionOrder.js).
  const [tankRanking, setTankRanking] = useState(null)
  // No tank on boot: the selector's ranking decides which one warms first (below).
  const { mountedId, requestEnvironment, state: environmentLoading } = useEnvironmentNavigation(null, tankRanking)
  // The tank being viewed; null while the selector is open. The mounted tank (above)
  // can differ: the one warming or paused under the selector, or the old one kept
  // mounted while the next one's files arrive.
  const [viewingTankId, setViewingTankId] = useState(null)
  // Bumped on every entry that needs a loading screen, so it remounts per visit.
  const [tankVisit, setTankVisit] = useState(0)
  const [loaderOpen, setLoaderOpen] = useState(false)
  const [tankVisitSeed] = useState(() => createTankVisitSeed())
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [fullscreenSupported, setFullscreenSupported] = useState(false)
  const [screenshotMode, setScreenshotMode] = useState(false)
  const [screenshotHelpVisible, setScreenshotHelpVisible] = useState(false)
  const [diverMode, setDiverMode] = useState(false)
  const [topMenuOpen, setTopMenuOpen] = useState(false)
  const [landingOpen, setLandingOpen] = useState(true)
  const [encyclopediaOpen, setEncyclopediaOpen] = useState(false)
  const [sourcesOpen, setSourcesOpen] = useState(false)
  const [changelogOpen, setChangelogOpen] = useState(false)
  const [encyclopediaSpeciesId, setEncyclopediaSpeciesId] = useState(null)
  const { muted: audioMuted, started: audioStarted, supported: audioSupported, startAudio, pauseAudio, stopAudio, toggleMuted: toggleAudioMuted } = useOceanAudio()
  const audioEnabled = audioStarted && !audioMuted
  const debugTapCount = useRef(0)
  const debugTapTimer = useRef(null)
  const changelogTapTimer = useRef(null)
  const screenshotExitHold = useRef(null)
  const topControlsRef = useRef(null)
  const mobileAtlasListFirst = useMediaQuery('(max-width: 880px) and (orientation: portrait)')
  const audioResumeTimers = useRef([])
  const audioNeedsGestureResume = useRef(false)
  const creatureData = useCreatures()
  // The animals did not load. Every reserve waits for them, so the loading screen says so.
  const creaturesMissing = !creatureData.loading && creatureData.creatures.length === 0

  // Persisted swim state (fishRuntimeStore) is keyed by creature id and only ever grows as tanks
  // are visited. When the live data set changes, drop snapshots for creatures that no longer
  // exist so the store tracks the union of all tanks' creatures, not stale/removed ones.
  useEffect(() => {
    const ids = new Set(creatureData.creatures.map(creature => String(creature.id)))
    import('./components/fishRuntimeStore').then(store => store.pruneFishRuntime(ids)).catch(() => {})
  }, [creatureData.creatures])

  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(Boolean(fullscreenElement()))
    setFullscreenSupported(Boolean(document.documentElement.requestFullscreen ?? document.documentElement.webkitRequestFullscreen))
    syncFullscreen()
    document.addEventListener('fullscreenchange', syncFullscreen)
    document.addEventListener('webkitfullscreenchange', syncFullscreen)
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen)
      document.removeEventListener('webkitfullscreenchange', syncFullscreen)
    }
  }, [])

  useEffect(() => {
    if (!topMenuOpen) return undefined

    const closeMenu = (event) => {
      if (topControlsRef.current?.contains(event.target)) return
      setTopMenuOpen(false)
    }

    const closeMenuOnEscape = (event) => {
      if (event.key !== 'Escape') return
      setTopMenuOpen(false)
    }

    window.addEventListener('pointerdown', closeMenu, { capture: true })
    window.addEventListener('keydown', closeMenuOnEscape)

    return () => {
      window.removeEventListener('pointerdown', closeMenu, { capture: true })
      window.removeEventListener('keydown', closeMenuOnEscape)
    }
  }, [topMenuOpen])

  useEffect(() => {
    if (screenshotMode) setTopMenuOpen(false)
  }, [screenshotMode])

  useEffect(() => {
    if (screenshotMode || diverMode) setEncyclopediaOpen(false)
  }, [screenshotMode, diverMode])

  // Esc exits the diver camera. While the mouse is locked the browser spends Esc on the
  // release and DiverCamera reports it through onExitDiverMode; this covers touch and an
  // unlocked mouse. Screenshot mode and the open menu each claim Esc first.
  useEffect(() => {
    if (!diverMode || screenshotMode || topMenuOpen) return undefined

    const exitOnEscape = (event) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setDiverMode(false)
    }

    window.addEventListener('keydown', exitOnEscape)
    return () => window.removeEventListener('keydown', exitOnEscape)
  }, [diverMode, screenshotMode, topMenuOpen])

  useEffect(() => {
    const playButtonSfx = (event) => {
      const button = event.target?.closest?.('button')
      if (!button || button.disabled || button.classList.contains('app-version-footnote')) return
      if (!audioMuted && !audioStarted) startAudio()
      window.setTimeout(() => triggerUiClickSound({ type: 'click' }), 80)
    }

    document.addEventListener('click', playButtonSfx)
    return () => document.removeEventListener('click', playButtonSfx)
  }, [audioMuted, audioStarted, startAudio])

  useEffect(() => {
    const clearAudioResumeTimers = () => {
      audioResumeTimers.current.forEach(timer => window.clearTimeout(timer))
      audioResumeTimers.current = []
    }

    const attemptAudioStartNow = () => {
      if (document.visibilityState === 'hidden' || audioMuted) return
      startAudio()
    }

    const queuePageOpenAudioStart = () => {
      clearAudioResumeTimers()
      AUDIO_BOOT_START_DELAYS_MS.forEach(delay => {
        const timer = window.setTimeout(attemptAudioStartNow, delay)
        audioResumeTimers.current.push(timer)
      })
    }

    // Product direction: audio should be enabled immediately when the tank page opens,
    // not only after a UI/canvas gesture. Browsers may still reject audible autoplay,
    // so keep the broad gesture path as a fallback, but always attempt page-open start first.
    if (!audioStarted) {
      audioNeedsGestureResume.current = true
      queuePageOpenAudioStart()
    } else {
      audioNeedsGestureResume.current = false
    }

    const pauseWhenBackgrounded = () => {
      clearAudioResumeTimers()
      audioNeedsGestureResume.current = true
      pauseAudio()
    }

    const resumeWhenForegrounded = () => {
      if (document.visibilityState === 'hidden' || audioMuted) return
      if (!audioStarted) {
        audioNeedsGestureResume.current = true
        queuePageOpenAudioStart()
        return
      }
      clearAudioResumeTimers()
      AUDIO_FOREGROUND_RESUME_DELAYS_MS.forEach(delay => {
        const timer = window.setTimeout(() => {
          if (document.visibilityState === 'hidden' || audioMuted) return
          startAudio()
        }, delay)
        audioResumeTimers.current.push(timer)
      })
    }

    const resumeOnNextGesture = () => {
      if (!audioNeedsGestureResume.current || document.visibilityState === 'hidden' || audioMuted) return
      clearAudioResumeTimers()
      startAudio()
    }

    const syncVisibilityAudio = () => {
      if (document.visibilityState === 'hidden') {
        pauseWhenBackgrounded()
        return
      }

      resumeWhenForegrounded()
    }

    document.addEventListener('visibilitychange', syncVisibilityAudio)
    window.addEventListener('pagehide', pauseWhenBackgrounded)
    window.addEventListener('blur', pauseWhenBackgrounded)
    window.addEventListener('pageshow', resumeWhenForegrounded)
    window.addEventListener('focus', resumeWhenForegrounded)
    // Mobile Safari is pickier than desktop: canvas pointer/touch starts can be
    // swallowed by gesture controls, while UI clicks still unlock audio. Listen
    // at both window/document and include touchend/click so any intentional tank
    // interaction can satisfy the Web Audio user-activation gate.
    window.addEventListener('pointerdown', resumeOnNextGesture, { capture: true, passive: true })
    window.addEventListener('pointerup', resumeOnNextGesture, { capture: true, passive: true })
    window.addEventListener('pointercancel', resumeOnNextGesture, { capture: true, passive: true })
    window.addEventListener('touchstart', resumeOnNextGesture, { capture: true, passive: true })
    window.addEventListener('touchend', resumeOnNextGesture, { capture: true, passive: true })
    window.addEventListener('touchcancel', resumeOnNextGesture, { capture: true, passive: true })
    window.addEventListener('click', resumeOnNextGesture, { capture: true })
    window.addEventListener('keydown', resumeOnNextGesture, { capture: true })
    document.addEventListener('pointerdown', resumeOnNextGesture, { capture: true, passive: true })
    document.addEventListener('pointerup', resumeOnNextGesture, { capture: true, passive: true })
    document.addEventListener('pointercancel', resumeOnNextGesture, { capture: true, passive: true })
    document.addEventListener('touchstart', resumeOnNextGesture, { capture: true, passive: true })
    document.addEventListener('touchend', resumeOnNextGesture, { capture: true, passive: true })
    document.addEventListener('touchcancel', resumeOnNextGesture, { capture: true, passive: true })
    document.addEventListener('click', resumeOnNextGesture, { capture: true })

    const audioSession = navigator?.audioSession
    const recoverInterruptedAudio = () => {
      if (document.visibilityState === 'hidden' || audioMuted || !audioStarted) return
      const state = audioSession?.state
      if (state && state !== 'active') {
        startAudio()
      }
    }
    audioSession?.addEventListener?.('statechange', recoverInterruptedAudio)
    if (audioSession && 'onstatechange' in audioSession) {
      audioSession.onstatechange = recoverInterruptedAudio
    }
    const audioSessionRecoveryTimer = window.setInterval(recoverInterruptedAudio, AUDIO_SESSION_RECOVERY_MS)

    return () => {
      clearAudioResumeTimers()
      audioNeedsGestureResume.current = false
      window.clearInterval(audioSessionRecoveryTimer)
      audioSession?.removeEventListener?.('statechange', recoverInterruptedAudio)
      if (audioSession?.onstatechange === recoverInterruptedAudio) {
        audioSession.onstatechange = null
      }
      document.removeEventListener('visibilitychange', syncVisibilityAudio)
      window.removeEventListener('pagehide', pauseWhenBackgrounded)
      window.removeEventListener('blur', pauseWhenBackgrounded)
      window.removeEventListener('pageshow', resumeWhenForegrounded)
      window.removeEventListener('focus', resumeWhenForegrounded)
      window.removeEventListener('pointerdown', resumeOnNextGesture, { capture: true })
      window.removeEventListener('pointerup', resumeOnNextGesture, { capture: true })
      window.removeEventListener('pointercancel', resumeOnNextGesture, { capture: true })
      window.removeEventListener('touchstart', resumeOnNextGesture, { capture: true })
      window.removeEventListener('touchend', resumeOnNextGesture, { capture: true })
      window.removeEventListener('touchcancel', resumeOnNextGesture, { capture: true })
      window.removeEventListener('click', resumeOnNextGesture, { capture: true })
      window.removeEventListener('keydown', resumeOnNextGesture, { capture: true })
      document.removeEventListener('pointerdown', resumeOnNextGesture, { capture: true })
      document.removeEventListener('pointerup', resumeOnNextGesture, { capture: true })
      document.removeEventListener('pointercancel', resumeOnNextGesture, { capture: true })
      document.removeEventListener('touchstart', resumeOnNextGesture, { capture: true })
      document.removeEventListener('touchend', resumeOnNextGesture, { capture: true })
      document.removeEventListener('touchcancel', resumeOnNextGesture, { capture: true })
      document.removeEventListener('click', resumeOnNextGesture, { capture: true })
    }
  }, [audioMuted, audioStarted, pauseAudio, startAudio, stopAudio])

  useEffect(() => {
    if (!screenshotMode) return undefined

    const clearExitHold = () => {
      if (!screenshotExitHold.current) return
      window.clearTimeout(screenshotExitHold.current.timer)
      screenshotExitHold.current = null
    }

    const exitScreenshotMode = () => {
      clearExitHold()
      setScreenshotMode(false)
      setScreenshotHelpVisible(false)
    }

    const exitOnEscape = (event) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      exitScreenshotMode()
    }

    const startExitHold = (event) => {
      if (event.pointerType === 'mouse') return
      clearExitHold()
      const startX = event.clientX
      const startY = event.clientY
      const pointerId = event.pointerId
      const timer = window.setTimeout(exitScreenshotMode, SCREENSHOT_EXIT_HOLD_MS)
      screenshotExitHold.current = { timer, pointerId, startX, startY }
    }

    const moveExitHold = (event) => {
      const hold = screenshotExitHold.current
      if (!hold || hold.pointerId !== event.pointerId) return
      if (Math.hypot(event.clientX - hold.startX, event.clientY - hold.startY) > SCREENSHOT_EXIT_MOVE_TOLERANCE) {
        clearExitHold()
      }
    }

    const endExitHold = (event) => {
      const hold = screenshotExitHold.current
      if (!hold || hold.pointerId !== event.pointerId) return
      clearExitHold()
    }

    window.addEventListener('keydown', exitOnEscape)
    window.addEventListener('pointerdown', startExitHold, { capture: true })
    window.addEventListener('pointermove', moveExitHold, { capture: true })
    window.addEventListener('pointerup', endExitHold, { capture: true })
    window.addEventListener('pointercancel', endExitHold, { capture: true })

    return () => {
      clearExitHold()
      window.removeEventListener('keydown', exitOnEscape)
      window.removeEventListener('pointerdown', startExitHold, { capture: true })
      window.removeEventListener('pointermove', moveExitHold, { capture: true })
      window.removeEventListener('pointerup', endExitHold, { capture: true })
      window.removeEventListener('pointercancel', endExitHold, { capture: true })
    }
  }, [screenshotMode])

  const toggleFullscreen = async () => {
    try {
      if (fullscreenElement()) {
        await exitAppFullscreen()
      } else {
        await requestAppFullscreen()
      }
    } catch (error) {
      console.warn('Fullscreen request failed', error)
    }
  }

  const openChangelog = () => {
    setTopMenuOpen(false)
    setChangelogOpen(true)
  }

  const clearChangelogTap = () => {
    if (!changelogTapTimer.current) return
    window.clearTimeout(changelogTapTimer.current)
    changelogTapTimer.current = null
  }

  const resetDebugTaps = () => {
    debugTapCount.current = 0
    clearChangelogTap()
    if (!debugTapTimer.current) return
    window.clearTimeout(debugTapTimer.current)
    debugTapTimer.current = null
  }

  const handleDebugTap = () => {
    if (debugTapTimer.current) {
      window.clearTimeout(debugTapTimer.current)
    }

    debugTapCount.current += 1
    clearChangelogTap()

    if (debugTapCount.current === 1) {
      changelogTapTimer.current = window.setTimeout(() => {
        changelogTapTimer.current = null
        openChangelog()
      }, CHANGELOG_TAP_DELAY_MS)
    }

    if (debugTapCount.current >= DEBUG_REQUIRED_TAPS) {
      resetDebugTaps()
      window.dispatchEvent(new CustomEvent(DEBUG_TOGGLE_EVENT))
      return
    }

    debugTapTimer.current = window.setTimeout(resetDebugTaps, DEBUG_TAP_WINDOW_MS)
  }

  const enterScreenshotMode = () => {
    setTopMenuOpen(false)
    setScreenshotMode(true)
    setScreenshotHelpVisible(true)
  }

  const toggleDiverMode = () => {
    setTopMenuOpen(false)
    setDiverMode(current => !current)
  }

  const exitDiverMode = () => setDiverMode(false)

  const handleAudioToggle = () => {
    if (!audioStarted) {
      startAudio()
      return
    }

    toggleAudioMuted()
  }

  const toggleTopMenu = () => {
    setTopMenuOpen(current => !current)
  }

  const openSources = () => {
    setTopMenuOpen(false)
    setSourcesOpen(true)
  }

  const openEncyclopedia = (speciesId = null) => {
    setTopMenuOpen(false)
    setEncyclopediaSpeciesId(speciesId)
    setEncyclopediaOpen(true)
  }

  // Dismissing the gate is a guaranteed user gesture, which is also the most
  // reliable moment to satisfy the Web Audio autoplay gate.
  const startLandingDive = () => {
    if (!audioMuted && !audioStarted) startAudio()
  }

  const leaveLandingGate = useCallback(() => setLandingOpen(false), [])

  const viewingTank = TANKS.find(t => t.id === viewingTankId) ?? null
  const mountedTank = TANKS.find(t => t.id === mountedId) ?? null
  const mountedBiome = BIOME_BY_ID.get(mountedTank?.biome)
  const inTank = Boolean(viewingTank)
  // The mounted tank has rendered its first frame (the loader's `ready`): its shaders are
  // compiled and textures uploaded, so it can stop rendering while nobody is looking.
  const mountedWarm = environmentLoading.phase === 'ready' && environmentLoading.activeId === mountedId
  // Not on screen: the selector is open, or the loader covers it while another tank's
  // files arrive. Warming (a first frame still owed) keeps rendering, hidden.
  const mountedHidden = !inTank || mountedId !== viewingTankId
  const mountedPaused = mountedHidden && mountedWarm
  // The landing descent follows the first reserve warming under the gate: the one the
  // selector ranked first, which rankTanks requested.
  const bootTank = TANKS.find(t => t.id === (environmentLoading.requestedId ?? tankRanking?.[0])) ?? null
  const bootDescent = environmentProgress(environmentLoading, bootTank?.id, creaturesMissing)
  // Per tank: its live species on this build's roster (`creaturesForTank`), plus those that live in
  // its landscape (`landscapeSpecies`, the corals), which have no rows. Empty until the animals are
  // in: the corals alone would read as the whole count.
  const speciesByTank = new Map(TANKS.map(tank => [tank.id, new Set(creatureData.creatures.length > 0 ? [
    ...creaturesForTank(creatureData.creatures, tank).map(creature => creature.species),
    ...(tank.landscapeSpecies ?? []),
  ] : [])]))
  const speciesCountByTank = new Map([...speciesByTank].map(([id, species]) => [id, species.size]))
  // The landing count is the union of the tanks, so rows for species no tank on this build shows
  // yet (one written ahead of its release, a hidden stand-in) are not counted.
  const tankSpeciesCount = new Set([...speciesByTank.values()].flatMap(species => [...species])).size

  // The selector reports its ranking on mount (under the landing gate) and whenever
  // its columns change. The first ranking warms the likeliest tank as a normal request,
  // as the default tank used to load behind the gate; once it has rendered, the loader
  // prefetches the next-ranked tank speculatively (useEnvironmentNavigation).
  const rankTanks = useCallback((ranked) => {
    setTankRanking(ranked)
    if (!environmentLoading.requestedId && ranked[0]) requestEnvironment(ranked[0])
  }, [environmentLoading.requestedId, requestEnvironment])

  // Every entry goes through the reserve's loading descent, even into the warm, paused
  // tank: the dive is part of arriving (Jeremy, dev_14), and a warm one is just short
  // (nothing to load, so it lands after the loader's minimum hold). Otherwise the loader
  // keeps the old tank mounted until the new one's files are in, then swaps it inside the
  // same canvas.
  const enterTank = (tankId) => {
    setViewingTankId(tankId)
    // Every dive asks again for animals that did not load.
    if (creaturesMissing) creatureData.reload()
    const env = environmentLoading
    const warm = tankId === mountedId && env.requestedId === tankId && env.phase === 'ready' && env.activeId === tankId
    if (!warm && (env.requestedId !== tankId || env.phase === 'error')) requestEnvironment(tankId)
    setTankVisit(visit => visit + 1)
    setLoaderOpen(true)
  }

  // The animals, the reserve's files, or both when the connection dropped.
  const retryTank = () => {
    if (creaturesMissing) creatureData.reload()
    if (viewingTankId && environmentLoading.phase === 'error') requestEnvironment(viewingTankId)
  }

  // Leaving pauses the tank under the selector rather than unmounting it, so the WebGL
  // context, compiled shaders and uploaded textures survive (docs/tank-design.md).
  const returnToSelector = () => {
    setTopMenuOpen(false)
    setDiverMode(false)
    setEncyclopediaOpen(false)
    setLoaderOpen(false)
    setViewingTankId(null)
  }

  const closeLoader = useCallback(() => setLoaderOpen(false), [])

  let page = null

  if (mountedTank && mountedBiome) {
    page = <LoadErrorBoundary title="The reserves could not open"><Suspense fallback={null}><TankView biome={mountedBiome} tank={mountedTank} hidden={mountedHidden} paused={mountedPaused} creatures={creatureData.creatures} creatureDataLoading={creatureData.loading} creatureDataSource={creatureData.source} creatureDataError={creatureData.error} tankVisitSeed={tankVisitSeed} screenshotMode={screenshotMode} diverMode={diverMode} onExitDiverMode={exitDiverMode} onOpenEncyclopedia={openEncyclopedia} /></Suspense></LoadErrorBoundary>
  }

  return (
    <>
      {page}
      {/* Mounted under the landing gate, so the dive clears straight onto it and its
          ranking can start warming the likeliest tank while the gate is still up. Every
          control behind the gate is inert until then: Tab and Enter belong to the gate. */}
      {!inTank && (
        <EnvironmentSelector
          tanks={TANKS}
          biomesById={BIOME_BY_ID}
          speciesCountByTank={speciesCountByTank}
          initialTankId={mountedId}
          covered={landingOpen}
          atlasOpen={encyclopediaOpen}
          onRank={rankTanks}
          onSelect={enterTank}
        />
      )}
      {inTank && loaderOpen && (
        <EnvironmentLoader
          key={tankVisit}
          tank={viewingTank}
          creaturesMissing={creaturesMissing}
          onDone={closeLoader}
          onRetry={retryTank}
          onBack={returnToSelector}
        />
      )}
      {landingOpen && !screenshotMode && (
        <LandingGate
          speciesCount={tankSpeciesCount}
          descent={bootDescent}
          onDive={startLandingDive}
          onEnter={leaveLandingGate}
        />
      )}
      {/* Screenshot mode is the one place the tube effect has to go: captures are
          meant to show the scene, not the interface it is framed by. */}
      {!screenshotMode && <div className="crt-screen" aria-hidden="true" />}
      {inTank && !loaderOpen && !screenshotMode && !diverMode && (
        <button type="button" className="environment-back crt-button" onClick={returnToSelector}>
          <svg className="environment-back-icon" aria-hidden="true" viewBox="0 0 24 24">
            <path d="M15 5 8 12l7 7" />
          </svg>
          <span className="environment-back-label">Reserves</span>
          <span className="environment-back-current">{viewingTank.name}</span>
        </button>
      )}
      {!screenshotMode && (
        <div className={`top-controls${topMenuOpen ? ' is-open' : ''}`} ref={topControlsRef} inert={landingOpen}>
          {/* Search and the Atlas both lead to a followed fish or a full-screen page; the
              diver keeps only the menu, which is also the way back up on a phone. */}
          {inTank && !diverMode && <SearchControl creatures={creatureData.creatures} active />}
          {!diverMode && (
            <button
              className="encyclopedia-toggle"
              type="button"
              aria-label="Open THE ATLAS"
              aria-pressed={encyclopediaOpen}
              onClick={() => openEncyclopedia()}
            >
              <svg className="top-control-icon" aria-hidden="true" viewBox="0 0 24 24">
                <path d="M5 4.5h10.5A3.5 3.5 0 0 1 19 8v11.5H8.5A3.5 3.5 0 0 0 5 23V4.5Z" />
                <path d="M8.5 8h6" />
                <path d="M8.5 11.5h5" />
              </svg>
            </button>
          )}
          <button
            className="top-menu-toggle"
            type="button"
            aria-label={topMenuOpen ? 'Close controls menu' : 'Open controls menu'}
            aria-expanded={topMenuOpen}
            onClick={toggleTopMenu}
          >
            <svg className="top-control-icon" aria-hidden="true" viewBox="0 0 24 24">
              <path d="M5 7h14" />
              <path d="M5 12h14" />
              <path d="M5 17h14" />
            </svg>
          </button>
          <div className="top-controls-menu" role="menu" aria-label="Controls" aria-hidden={!topMenuOpen}>
            <button
              className={`sources-toggle${sourcesOpen ? ' is-active' : ''}`}
              type="button"
              role="menuitem"
              aria-label="Open sources"
              aria-pressed={sourcesOpen}
              onClick={openSources}
            >
              <svg className="top-control-icon" aria-hidden="true" viewBox="0 0 24 24">
                <path d="M10.6 13.4a3.7 3.7 0 0 0 5.2 0l2.4-2.4a3.7 3.7 0 0 0-5.2-5.2l-1.3 1.3" />
                <path d="M13.4 10.6a3.7 3.7 0 0 0-5.2 0l-2.4 2.4a3.7 3.7 0 0 0 5.2 5.2l1.3-1.3" />
              </svg>
            </button>
            {/* Both act on a live tank; the selector has nothing to shoot or dive into. */}
            {inTank && (
              <>
                <button
                  className="screenshot-toggle"
                  type="button"
                  role="menuitem"
                  aria-label="Enter screenshot mode"
                  onClick={enterScreenshotMode}
                >
                  <svg className="top-control-icon" aria-hidden="true" viewBox="0 0 24 24">
                    <path d="M4 8.5h3.2l1.2-2h7.2l1.2 2H20v9.5H4V8.5Z" />
                    <path d="M12 11a3.1 3.1 0 1 0 0 6.2 3.1 3.1 0 0 0 0-6.2Z" />
                  </svg>
                </button>
                <button
                  className={`diver-toggle${diverMode ? ' is-active' : ''}`}
                  type="button"
                  role="menuitem"
                  aria-label={diverMode ? 'Exit diver camera' : 'Enter diver camera'}
                  aria-pressed={diverMode}
                  onClick={toggleDiverMode}
                >
                  {/* Dive mask with a snorkel. */}
                  <svg className="top-control-icon" aria-hidden="true" viewBox="0 0 24 24">
                    <path d="M3 9.6A2.1 2.1 0 0 1 5.1 7.5h10.8A2.1 2.1 0 0 1 18 9.6v2.8a2.1 2.1 0 0 1-2.1 2.1h-2.2a1.6 1.6 0 0 1-1.4-.9l-.4-.8a1 1 0 0 0-1.8 0l-.4.8a1.6 1.6 0 0 1-1.4.9H5.1A2.1 2.1 0 0 1 3 12.4V9.6Z" />
                    <path d="M21 4v10.5a4 4 0 0 1-4 4h-2" />
                  </svg>
                </button>
              </>
            )}
            <button
              className={`audio-toggle${audioEnabled ? ' is-active' : ''}`}
              type="button"
              role="menuitem"
              aria-label={audioEnabled ? 'Mute audio' : 'Unmute audio'}
              aria-pressed={audioEnabled}
              title={audioSupported ? undefined : 'Audio unavailable'}
              disabled={!audioSupported}
              onClick={handleAudioToggle}
            >
              <svg className="top-control-icon" aria-hidden="true" viewBox="0 0 24 24">
                {!audioEnabled ? (
                  <>
                    <path d="M4 10v4h3.5L13 19V5L7.5 10H4Z" />
                    <path d="m17 9 4 6m0-6-4 6" />
                  </>
                ) : (
                  <>
                    <path d="M4 10v4h3.5L13 19V5L7.5 10H4Z" />
                    <path d="M16.5 8.5a5 5 0 0 1 0 7M18.8 6.2a8.2 8.2 0 0 1 0 11.6" />
                  </>
                )}
              </svg>
            </button>
            {fullscreenSupported && (
              <button
                className={`fullscreen-toggle${isFullscreen ? ' is-active' : ''}`}
                type="button"
                role="menuitem"
                aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
                aria-pressed={isFullscreen}
                onClick={toggleFullscreen}
              >
                <svg className="top-control-icon" aria-hidden="true" viewBox="0 0 24 24">
                  {isFullscreen ? (
                    <>
                      <path d="M9 4v5H4" />
                      <path d="m4 9 5-5" />
                      <path d="M15 20v-5h5" />
                      <path d="m20 15-5 5" />
                    </>
                  ) : (
                    <>
                      <path d="M4 9V4h5" />
                      <path d="m4 4 6 6" />
                      <path d="M20 15v5h-5" />
                      <path d="m20 20-6-6" />
                    </>
                  )}
                </svg>
              </button>
            )}
          </div>
        </div>
      )}
      {screenshotHelpVisible && (
        <div className="screenshot-help" role="dialog" aria-modal="true" aria-labelledby="screenshot-help-title">
          <div className="screenshot-help-card">
            <div id="screenshot-help-title" className="screenshot-help-title">Screenshot mode</div>
            <div className="screenshot-help-copy screenshot-help-copy--desktop">Press Esc to exit</div>
            <div className="screenshot-help-copy screenshot-help-copy--mobile">Long-press anywhere to exit</div>
            <button className="screenshot-help-button" type="button" onClick={() => setScreenshotHelpVisible(false)}>
              OK
            </button>
          </div>
        </div>
      )}
      {!screenshotMode && sourcesOpen && <SourcesModal onClose={() => setSourcesOpen(false)} />}
      {!screenshotMode && changelogOpen && <ChangelogModal onClose={() => setChangelogOpen(false)} />}
      {!screenshotMode && encyclopediaOpen && (
        <LoadErrorBoundary title="The Atlas could not open" onClose={() => setEncyclopediaOpen(false)}>
          <Suspense fallback={null}>
            <EncyclopediaPage
              initialSpeciesId={encyclopediaSpeciesId}
              mobileListFirst={mobileAtlasListFirst}
              onClose={() => setEncyclopediaOpen(false)}
            />
          </Suspense>
        </LoadErrorBoundary>
      )}
      {/* Taps are counted as the pointer comes up. A click without one (`detail` 0) is Enter, Space or a screen reader. */}
      {!screenshotMode && (
        <button
          className="app-version-footnote"
          type="button"
          inert={landingOpen}
          aria-label="Show changelog"
          aria-haspopup="dialog"
          onPointerUp={handleDebugTap}
          onClick={(event) => { if (event.detail === 0) openChangelog() }}
          onContextMenu={(event) => event.preventDefault()}
        >
          <span className="version-label-full">{APP_VERSION_LABEL}</span>
          <span className="version-label-short">{APP_VERSION_SHORT_LABEL}</span>
        </button>
      )}
    </>
  )
}
