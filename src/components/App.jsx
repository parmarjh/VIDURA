/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import {
  useRef,
  useState,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo
} from 'react'
import c from 'clsx'
import {
  snapPhoto,
  uploadPhoto,
  deletePhoto,
  makeGif,
  hideGif,
  setCustomPrompt,
  setPhotoFilter,
  setPhotoAdjustment,
  setCropMode,
  setZoom,
  setListening,
  makeVideo,
  hideVideo,
  toggleVoiceCommandListening,
  enterSelectionMode,
  exitSelectionMode,
  togglePhotoSelection,
  openGifOptions,
  closeGifOptions,
  upscalePhoto,
  openGifModal,
  openBulkEditModal,
  closeBulkEditModal,
  applyFilterToSelected,
  applyAdjustmentToSelected,
  deleteSelectedPhotos,
  openBatchSaveModal,
  closeBatchSaveModal,
  batchSavePhotos,
  toggleAvatarMode,
  exitAvatarMode,
  setSelectedAvatar,
  toggleFaceDetection,
  applyAvatarToPhoto,
  setGalleryFilter,
  setGallerySort,
  toggleLiveFilterMode,
  setLiveFilter,
  setLiveFilterOutput,
  saveLiveFilterFrame
} from '../lib/actions'
import useStore from '../lib/store'
import imageData from '../lib/imageData'
import modes from '../lib/modes'
import avatars from '../lib/avatars'
import faceapi, {loadModels} from '../lib/faceapi'
import gen from '../lib/llm'

const canvas = document.createElement('canvas')
const ctx = canvas.getContext('2d')

const filters = {
  none: {
    name: 'None',
    value: 'none'
  },
  sepia: {
    name: 'Sepia',
    value: 'sepia(1)'
  },
  grayscale: {
    name: 'B&W',
    value: 'grayscale(1)',
    alias: 'black and white'
  },
  vintage: {
    name: 'Vintage',
    value: 'sepia(0.6) contrast(0.9) brightness(1.1) saturate(1.2)'
  },
  invert: {
    name: 'Invert',
    value: 'invert(1)'
  },
  saturate: {
    name: 'Saturate',
    value: 'saturate(2)'
  },
  cool: {
    name: 'Cool',
    value: 'contrast(1.1) brightness(1.1) saturate(1.5) hue-rotate(-20deg)'
  },
  warm: {
    name: 'Warm',
    value: 'sepia(0.4) saturate(1.5) contrast(1.1)'
  }
}

const generateFilterString = photo => {
  if (!photo) return 'none'

  const parts = []
  if (photo.filter && filters[photo.filter]?.value !== 'none') {
    parts.push(filters[photo.filter].value)
  }

  if (photo.adjustments) {
    if (photo.adjustments.brightness !== 100) {
      parts.push(`brightness(${photo.adjustments.brightness / 100})`)
    }
    if (photo.adjustments.contrast !== 100) {
      parts.push(`contrast(${photo.adjustments.contrast / 100})`)
    }
    if (photo.adjustments.saturation !== 100) {
      parts.push(`saturate(${photo.adjustments.saturation / 100})`)
    }
    if (photo.adjustments.hue !== 0) {
      parts.push(`hue-rotate(${photo.adjustments.hue}deg)`)
    }
  }

  return parts.length > 0 ? parts.join(' ') : 'none'
}

const LandingPage = ({onStart}) => {
  return (
    <div className="landing-container">
      <div className="landing-content">
        <h1 className="landing-title">📸 VidAura</h1>
        <p className="landing-subtitle">
          Video + Aura. Create magical AI effects, animations, and videos with
          your webcam.
        </p>
        <div className="features-grid">
          <div className="feature-card">
            <span className="icon">auto_awesome</span>
            <h3>Live AI Effects</h3>
            <p>Transform photos with dozens of creative styles.</p>
          </div>
          <div className="feature-card">
            <span className="icon">movie</span>
            <h3>Image-to-Video</h3>
            <p>Bring your static creations to life as animations.</p>
          </div>
          <div className="feature-card">
            <span className="icon">face_retouching_natural</span>
            <h3>Live Avatars</h3>
            <p>Become a character with real-time avatar mode.</p>
          </div>
          <div className="feature-card">
            <span className="icon">gif_box</span>
            <h3>GIF Creation</h3>
            <p>Bundle your favorite results into animated GIFs.</p>
          </div>
        </div>
      </div>
      <button className="start-button" onClick={onStart} title="Launch Camera">
        <span className="icon">keyboard_arrow_up</span>
      </button>
    </div>
  )
}

const BulkEditModal = ({onClose}) => {
  const [adjustments, setAdjustments] = useState({
    brightness: 100,
    contrast: 100,
    saturation: 100,
    hue: 0,
    vignette: 0
  })

  const handleAdjustmentChange = (adj, value) => {
    setAdjustments(prev => ({...prev, [adj]: value}))
    applyAdjustmentToSelected(adj, value)
  }

  return (
    <div className="gif-options-overlay" onClick={onClose}>
      <div className="gif-options-modal" onClick={e => e.stopPropagation()}>
        <h2>Bulk Edit</h2>
        <div className="control-tabs" style={{borderBottom: 'none'}}>
          <button className="active">Filters & Adjustments</button>
        </div>
        <div className="filterSelector">
          <ul>
            {Object.entries(filters).map(([key, {name}]) => (
              <li key={key}>
                <button onClick={() => applyFilterToSelected(key)}>{name}</button>
              </li>
            ))}
          </ul>
        </div>
        <div className="adjustment-controls" style={{paddingTop: '15px'}}>
          <div className="adjustment-item">
            <label>Brightness: {adjustments.brightness}%</label>
            <input
              type="range"
              min="0"
              max="200"
              value={adjustments.brightness}
              onChange={e =>
                handleAdjustmentChange('brightness', Number(e.target.value))
              }
            />
          </div>
          <div className="adjustment-item">
            <label>Contrast: {adjustments.contrast}%</label>
            <input
              type="range"
              min="0"
              max="200"
              value={adjustments.contrast}
              onChange={e =>
                handleAdjustmentChange('contrast', Number(e.target.value))
              }
            />
          </div>
          <div className="adjustment-item">
            <label>Saturation: {adjustments.saturation}%</label>
            <input
              type="range"
              min="0"
              max="200"
              value={adjustments.saturation}
              onChange={e =>
                handleAdjustmentChange('saturation', Number(e.target.value))
              }
            />
          </div>
          <div className="adjustment-item">
            <label>Hue: {adjustments.hue}°</label>
            <input
              type="range"
              min="-180"
              max="180"
              value={adjustments.hue}
              onChange={e => handleAdjustmentChange('hue', Number(e.target.value))}
            />
          </div>
          <div className="adjustment-item">
            <label>Vignette: {adjustments.vignette}%</label>
            <input
              type="range"
              min="0"
              max="100"
              value={adjustments.vignette}
              onChange={e =>
                handleAdjustmentChange('vignette', Number(e.target.value))
              }
            />
          </div>
        </div>
        <div className="modal-actions">
          <button className="button" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

const BatchSaveModal = ({onClose}) => {
  const [saveOptions, setSaveOptions] = useState({format: 'jpeg', quality: 90})
  const selectedPhotoIds = useStore.use.selectedPhotoIds()

  const handleDownload = () => {
    batchSavePhotos(saveOptions)
  }

  return (
    <div className="gif-options-overlay" onClick={onClose}>
      <div className="gif-options-modal" onClick={e => e.stopPropagation()}>
        <h2>Save {selectedPhotoIds.length} Photos</h2>
        <div className="save-options" style={{padding: '10px 0'}}>
          <fieldset className="save-format-selector">
            <legend>Format:</legend>
            <div>
              <input
                type="radio"
                id="batch-jpeg"
                name="format"
                value="jpeg"
                checked={saveOptions.format === 'jpeg'}
                onChange={e =>
                  setSaveOptions(o => ({...o, format: e.target.value}))
                }
              />
              <label htmlFor="batch-jpeg">JPEG</label>
            </div>
            <div>
              <input
                type="radio"
                id="batch-png"
                name="format"
                value="png"
                checked={saveOptions.format === 'png'}
                onChange={e =>
                  setSaveOptions(o => ({...o, format: e.target.value}))
                }
              />
              <label htmlFor="batch-png">PNG</label>
            </div>
          </fieldset>
          {saveOptions.format === 'jpeg' && (
            <div className="save-quality-slider">
              <label>Quality: {saveOptions.quality}%</label>
              <input
                type="range"
                className="quality-slider"
                min="1"
                max="100"
                value={saveOptions.quality}
                onChange={e =>
                  setSaveOptions(o => ({
                    ...o,
                    quality: Number(e.target.value)
                  }))
                }
              />
            </div>
          )}
        </div>
        <div className="modal-actions">
          <button className="button" onClick={onClose}>
            Cancel
          </button>
          <button className="button" onClick={handleDownload}>
            Download All
          </button>
        </div>
      </div>
    </div>
  )
}

const AiFilterSelector = ({activeFilter, onSelectFilter}) => {
  const allModes = useMemo(
    () => ({none: {name: 'None', emoji: '🚫'}, ...modes}),
    []
  )

  return (
    <div className="filterSelector live-ai-filters">
      <ul>
        {Object.entries(allModes).map(([key, {name, emoji}]) => (
          <li key={key}>
            <button
              className={c({active: activeFilter === key})}
              onClick={() => onSelectFilter(key)}
            >
              {`${emoji} ${name}`}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function App() {
  const photos = useStore.use.photos()
  const customPrompt = useStore.use.customPrompt()
  const cropMode = useStore.use.cropMode()
  const gifInProgress = useStore.use.gifInProgress()
  const gifUrl = useStore.use.gifUrl()
  const zoom = useStore.use.zoom()
  const isListening = useStore.use.isListening()
  const isVoiceCommandListening = useStore.use.isVoiceCommandListening()
  const videoGenerationStatus = useStore.use.videoGenerationStatus()
  const generatedVideoUrl = useStore.use.generatedVideoUrl()
  const isSelectionMode = useStore.use.isSelectionMode()
  const selectedPhotoIds = useStore.use.selectedPhotoIds()
  const isGifOptionsOpen = useStore.use.isGifOptionsOpen()
  const isGifModalOpen = useStore.use.isGifModalOpen()
  const isBulkEditModalOpen = useStore.use.isBulkEditModalOpen()
  const isBatchSaveModalOpen = useStore.use.isBatchSaveModalOpen()
  const isAvatarModeActive = useStore.use.isAvatarModeActive()
  const selectedAvatar = useStore.use.selectedAvatar()
  const isFaceDetectionActive = useStore.use.isFaceDetectionActive()
  const galleryFilter = useStore.use.galleryFilter()
  const gallerySort = useStore.use.gallerySort()
  const isLiveFilterActive = useStore.use.isLiveFilterActive()
  const activeLiveFilter = useStore.use.activeLiveFilter()
  const liveFilterOutputUrl = useStore.use.liveFilterOutputUrl()

  const [cameraStarted, setCameraStarted] = useState(false)
  const [focusedPhotoId, setFocusedPhotoId] = useState(null)
  const [isModeSelectionOpen, setModeSelectionOpen] = useState(false)
  const [isCustomPromptOpen, setCustomPromptOpen] = useState(false)
  const [savePanelOpen, setSavePanelOpen] = useState(false)
  const [saveOptions, setSaveOptions] = useState({format: 'jpeg', quality: 90})
  const [activeControlTab, setActiveControlTab] = useState('filters')
  const [flash, setFlash] = useState(false)
  const [videoPlaybackRate, setVideoPlaybackRate] = useState(1)
  const [isVideoLooping, setIsVideoLooping] = useState(true)
  const [isVideoPlaying, setIsVideoPlaying] = useState(false)
  const [detectedFaces, setDetectedFaces] = useState([])
  const [modelsLoaded, setModelsLoaded] = useState(false)
  const [isVideoPromptOpen, setVideoPromptOpen] = useState(false)
  const [videoPrompt, setVideoPrompt] = useState('')
  const [avatarSearch, setAvatarSearch] = useState('')

  const videoRef = useRef(null)
  const generatedVideoRef = useRef(null)
  const fileInputRef = useRef(null)
  const customPromptRef = useRef(null)
  const videoContainerRef = useRef(null)
  const faceBoxContainerRef = useRef(null)
  const detectionInterval = useRef(null)
  const wakeLockRef = useRef(null)
  const keepAliveRef = useRef(null)
  const streamHealthRef = useRef(null)
  const [stream, setStream] = useState(null)
  const [isMobile] = useState(/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent))
  const [touchStart, setTouchStart] = useState(null)
  const [touchZoomStart, setTouchZoomStart] = useState(1)
  const [gifGenOptions, setGifGenOptions] = useState({
    fps: 10,
    loop: true,
    upscale: false
  })
  const isProcessingFrame = useRef(false)

  const focusedPhoto = photos.find(p => p.id === focusedPhotoId)

  const displayedPhotos = useMemo(() => {
    let sortedAndFiltered = [...photos]

    // Filtering
    if (galleryFilter !== 'all') {
      sortedAndFiltered = sortedAndFiltered.filter(
        p => p.mode === galleryFilter
      )
    }

    // Sorting
    if (gallerySort === 'newest') {
      sortedAndFiltered.sort((a, b) => b.createdAt - a.createdAt)
    } else if (gallerySort === 'oldest') {
      sortedAndFiltered.sort((a, b) => a.createdAt - b.createdAt)
    }

    return sortedAndFiltered
  }, [photos, galleryFilter, gallerySort])

  const handleStart = useCallback(async () => {
    setCameraStarted(true)
    await loadModels()
    setModelsLoaded(true)
    try {
      // Mobile-optimized constraints
      const constraints = {
        video: {
          facingMode: 'user',
          width: isMobile ? { ideal: 1280 } : 1920,
          height: isMobile ? { ideal: 720 } : 1080,
          frameRate: isMobile ? { min: 15, ideal: 24 } : { ideal: 30 },
          aspectRatio: { ideal: 16/9 }
        }
      };

      const s = await navigator.mediaDevices.getUserMedia(constraints);
      setStream(s);

      // Set up keep-alive ping for mobile
      if (isMobile) {
        keepAliveRef.current = setInterval(() => {
          if (videoRef.current && !videoRef.current.paused) {
            const ctx = document.createElement('canvas').getContext('2d');
            ctx.drawImage(videoRef.current, 0, 0, 1, 1);
          }
        }, 2000);
      }

      // Set up stream health monitoring
      streamHealthRef.current = setInterval(() => {
        const tracks = s.getVideoTracks();
        if (tracks.length === 0 || !tracks[0].enabled) {
          handleStreamFailure();
        }
      }, 1000);

    } catch (e) {
      console.error('Could not start camera', e);
      handleStreamFailure();
    }
  }, [])

  const handleStreamFailure = useCallback(async () => {
    if (!cameraStarted) return;
    
    console.log('Attempting to recover camera stream...');
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: isMobile ? { ideal: 1280 } : 1920,
          height: isMobile ? { ideal: 720 } : 1080,
          frameRate: isMobile ? { min: 15, ideal: 24 } : { ideal: 30 },
          aspectRatio: { ideal: 16/9 }
        }
      });
      setStream(newStream);
    } catch (e) {
      console.error('Failed to recover camera stream:', e);
      // If recovery fails, restart the camera completely
      handleCloseCamera();
      handleStart();
    }
  }, [cameraStarted]);

  const detectFaces = useCallback(async () => {
    if (
      videoRef.current &&
      !videoRef.current.paused &&
      !videoRef.current.ended
    ) {
      const video = videoRef.current
      const displaySize = {width: video.clientWidth, height: video.clientHeight}
      const detections = await faceapi.detectAllFaces(
        video,
        new faceapi.TinyFaceDetectorOptions()
      )
      const resizedDetections = faceapi.resizeResults(detections, displaySize)
      setDetectedFaces(resizedDetections.map(d => d.detection))
    }
  }, [])

  const handleCloseCamera = useCallback(() => {
    setCameraStarted(false)
    if (stream) {
      stream.getTracks().forEach(track => {
        track.stop();
      });
    }
    setStream(null)
    setFocusedPhotoId(null)
    exitAvatarMode()
    if (detectionInterval.current) {
      clearInterval(detectionInterval.current)
    }
    if (keepAliveRef.current) {
      clearInterval(keepAliveRef.current)
    }
    if (streamHealthRef.current) {
      clearInterval(streamHealthRef.current)
    }
    setDetectedFaces([])
    
    // Release wake lock
    if (wakeLockRef.current) {
      wakeLockRef.current.release()
      wakeLockRef.current = null
    }
  }, [])

  // Effect for managing the camera stream lifecycle
  useEffect(() => {
    if (stream && videoRef.current) {
      videoRef.current.srcObject = stream;
      
      // Handle page visibility changes
      const handleVisibilityChange = () => {
        if (document.visibilityState === 'visible' && cameraStarted) {
          handleStreamFailure(); // Attempt to recover stream when page becomes visible
        }
      };
      
      document.addEventListener('visibilitychange', handleVisibilityChange);
      
      // Handle track ended events
      const tracks = stream.getTracks();
      tracks.forEach(track => {
        track.addEventListener('ended', () => handleStreamFailure());
      });
      
      return () => {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        if (stream) {
          stream.getTracks().forEach(track => {
            track.stop();
            track.removeEventListener('ended', () => {});
          });
        }
      };
    }
  }, [stream, cameraStarted, isMobile])

  // Effect for managing the face detection interval
  useEffect(() => {
    if (stream && videoRef.current && modelsLoaded && isFaceDetectionActive) {
      detectionInterval.current = setInterval(detectFaces, 200)
    } else {
      setDetectedFaces([]) // Clear faces if detection is off or dependencies not ready
    }
    return () => {
      if (detectionInterval.current) {
        clearInterval(detectionInterval.current)
        detectionInterval.current = null
      }
    }
  }, [stream, modelsLoaded, isFaceDetectionActive, detectFaces])

  // Effect for real-time AI filters
  useEffect(() => {
    const tempCanvas = document.createElement('canvas')
    const tempCtx = tempCanvas.getContext('2d')
    let animationFrameId

    const processFrame = async () => {
      const state = useStore.getState()
      if (
        !state.isLiveFilterActive ||
        state.activeLiveFilter === 'none' ||
        !videoRef.current ||
        videoRef.current.paused ||
        videoRef.current.videoWidth === 0 ||
        isProcessingFrame.current
      ) {
        animationFrameId = requestAnimationFrame(processFrame)
        return
      }

      isProcessingFrame.current = true

      const video = videoRef.current
      // Downscale for performance
      tempCanvas.width = video.videoWidth / 4
      tempCanvas.height = video.videoHeight / 4
      tempCtx.drawImage(video, 0, 0, tempCanvas.width, tempCanvas.height)
      const inputUrl = tempCanvas.toDataURL('image/jpeg', 0.7)

      try {
        const prompt = modes[state.activeLiveFilter]?.prompt
        if (prompt) {
          const outputUrl = await gen({
            model: 'gemini-2.5-flash-image-preview',
            prompt,
            inputFile: inputUrl
          })
          if (
            outputUrl &&
            useStore.getState().activeLiveFilter === state.activeLiveFilter
          ) {
            setLiveFilterOutput(inputUrl, outputUrl)
          }
        }
      } catch (error) {
        if (error.name !== 'AbortError') {
          console.error('Live filter frame generation failed:', error)
        }
      } finally {
        isProcessingFrame.current = false
        animationFrameId = requestAnimationFrame(processFrame)
      }
    }

    if (isLiveFilterActive) {
      animationFrameId = requestAnimationFrame(processFrame)
    } else {
      setLiveFilterOutput(null, null)
    }

    return () => {
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId)
      }
    }
  }, [isLiveFilterActive, activeLiveFilter])

  useLayoutEffect(() => {
    const videoEl = videoRef.current
    const containerEl = videoContainerRef.current
    const overlayEl = faceBoxContainerRef.current
    if (!videoEl || !containerEl || !overlayEl) return

    const updateOverlay = () => {
      const videoRect = videoEl.getBoundingClientRect()
      const containerRect = containerEl.getBoundingClientRect()
      overlayEl.style.top = `${videoRect.top - containerRect.top}px`
      overlayEl.style.left = `${videoRect.left - containerRect.left}px`
      overlayEl.style.width = `${videoRect.width}px`
      overlayEl.style.height = `${videoRect.height}px`
    }

    const observer = new ResizeObserver(updateOverlay)
    observer.observe(videoEl)
    updateOverlay()

    return () => observer.disconnect()
  }, [cameraStarted, zoom])

  useEffect(() => {
    if (generatedVideoRef.current) {
      generatedVideoRef.current.playbackRate = videoPlaybackRate
    }
  }, [videoPlaybackRate])

  useEffect(() => {
    if (generatedVideoUrl) {
      setIsVideoPlaying(false)
    }
  }, [generatedVideoUrl])

  useEffect(() => {
    const video = generatedVideoRef.current
    if (!video) return
    if (isVideoPlaying) {
      video.play().catch(e => console.error('Video play failed:', e))
    } else {
      video.pause()
    }
  }, [isVideoPlaying])

  const handleCloseVideo = () => {
    hideVideo()
    setFocusedPhotoId(null)
    setVideoPlaybackRate(1)
    setIsVideoLooping(true)
    setIsVideoPlaying(false)
  }

  const handleSnap = useCallback(
    mode => {
      if (!videoRef.current) return
      setFlash(true)
      setTimeout(() => setFlash(false), 200)

      const video = videoRef.current
      const videoWidth = video.videoWidth
      const videoHeight = video.videoHeight

      let sx = 0,
        sy = 0,
        sWidth = videoWidth,
        sHeight = videoHeight

      if (cropMode === 'square') {
        const size = Math.min(videoWidth, videoHeight)
        sx = (videoWidth - size) / 2
        sy = (videoHeight - size) / 2
        sWidth = size
        sHeight = size
      }

      canvas.width = sWidth
      canvas.height = sHeight
      ctx.drawImage(video, sx, sy, sWidth, sHeight, 0, 0, sWidth, sHeight)

      snapPhoto(canvas.toDataURL('image/jpeg'), mode)
      setModeSelectionOpen(false)
    },
    [cropMode]
  )

  const handleLiveCapture = useCallback(() => {
    if (liveFilterOutputUrl) {
      saveLiveFilterFrame()
      setFlash(true)
      setTimeout(() => setFlash(false), 200)
    }
  }, [liveFilterOutputUrl])

  const handleCustomSnap = useCallback(() => {
    handleSnap('custom')
    setCustomPromptOpen(false)
  }, [handleSnap])

  const handleModeSelect = useCallback(
    mode => {
      if (mode === 'custom') {
        setModeSelectionOpen(false)
        setCustomPromptOpen(true)
        setTimeout(() => customPromptRef.current?.focus(), 100)
      } else {
        handleSnap(mode)
      }
    },
    [handleSnap]
  )

  const handleFileUpload = useCallback(e => {
    const file = e.target.files[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = () => {
      uploadPhoto(reader.result, 'custom')
    }
    reader.readAsDataURL(file)
  }, [])

  const handleTouchStart = e => {
    if (e.touches.length === 2) {
      e.preventDefault()
      const dist = Math.hypot(
        e.touches[0].pageX - e.touches[1].pageX,
        e.touches[0].pageY - e.touches[1].pageY
      )
      setTouchStart(dist)
      setTouchZoomStart(zoom)
    }
  }

  const handleTouchMove = e => {
    if (e.touches.length === 2) {
      e.preventDefault()
      const dist = Math.hypot(
        e.touches[0].pageX - e.touches[1].pageX,
        e.touches[0].pageY - e.touches[1].pageY
      )
      if (touchStart) {
        const scale = dist / touchStart
        const newZoom = Math.max(1, Math.min(3, touchZoomStart * scale))
        setZoom(newZoom)
      }
    }
  }

  const handleTouchEnd = () => {
    setTouchStart(null)
  }

  const handleDownload = () => {
    const photo = focusedPhoto
    if (!photo) return
    const url = photo.hasUpscaled
      ? imageData.upscaled[photo.id]
      : imageData.outputs[photo.id]

    const tempCanvas = document.createElement('canvas')
    const tempCtx = tempCanvas.getContext('2d')
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      tempCanvas.width = img.width
      tempCanvas.height = img.height
      tempCtx.filter = generateFilterString(photo)
      tempCtx.drawImage(img, 0, 0)

      if (photo.adjustments.vignette > 0) {
        const w = tempCanvas.width
        const h = tempCanvas.height
        const vignetteAmount = photo.adjustments.vignette / 100
        const outerRadius = Math.sqrt(w * w + h * h) / 2
        const innerRadius = outerRadius * (1 - vignetteAmount)
        const gradient = tempCtx.createRadialGradient(
          w / 2,
          h / 2,
          innerRadius,
          w / 2,
          h / 2,
          outerRadius
        )
        gradient.addColorStop(0, 'rgba(0,0,0,0)')
        gradient.addColorStop(1, `rgba(0,0,0,${vignetteAmount * 0.9})`)
        tempCtx.fillStyle = gradient
        tempCtx.fillRect(0, 0, w, h)
      }

      const format = saveOptions.format
      const quality = saveOptions.quality / 100
      const dataUrl = tempCanvas.toDataURL(`image/${format}`, quality)

      const a = document.createElement('a')
      a.href = dataUrl
      a.download = `VidAura.${format}`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      setSavePanelOpen(false)
    }
    img.src = url
  }

  useEffect(() => {
    if (!isVoiceCommandListening) return
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      console.warn('Speech Recognition API not supported in this browser.')
      return
    }

    const recognition = new SpeechRecognition()
    recognition.continuous = false
    recognition.interimResults = false

    recognition.onresult = event => {
      const command = event.results[event.results.length - 1][0].transcript
        .trim()
        .toLowerCase()

      if (focusedPhotoId) {
        // Context: A photo is focused, listen for commands.
        const focusedPhoto = useStore
          .getState()
          .photos.find(p => p.id === focusedPhotoId)
        if (!focusedPhoto) return

        // 1. Check for filter commands (instant)
        for (const [key, {name, alias}] of Object.entries(filters)) {
          if (
            command.includes(name.toLowerCase()) ||
            (alias && command.includes(alias))
          ) {
            setPhotoFilter(focusedPhotoId, key)
            return // Command processed
          }
        }

        // 2. Check for mode commands (generative, creates a new photo)
        for (const key of Object.keys(modes)) {
          if (command.includes(modes[key].name.toLowerCase())) {
            const originalInput = imageData.inputs[focusedPhoto.id]
            if (originalInput) {
              // Create a new photo with the new effect
              snapPhoto(originalInput, key)
            }
            return // Command processed
          }
        }
      } else {
        // Context: No photo focused, listen for capture commands.
        for (const key of Object.keys(modes)) {
          if (command.includes(modes[key].name.toLowerCase())) {
            handleSnap(key)
            return // Command processed
          }
        }
        if (command.includes('take photo') || command.includes('capture')) {
          setModeSelectionOpen(true)
          return // Command processed
        }
      }
    }

    recognition.onend = () => {
      // Keep listening as long as the mode is active
      if (useStore.getState().isVoiceCommandListening) {
        try {
          recognition.start()
        } catch (e) {
          // This can happen if start() is called while it's already running on some browsers
          console.warn("Speech recognition couldn't be restarted:", e.message)
        }
      }
    }

    recognition.onerror = event => {
      console.error('Speech recognition error:', event.error)
    }

    try {
      recognition.start()
    } catch (e) {
      console.error('Speech recognition could not be started:', e.message)
    }

    return () => {
      recognition.onend = null // Important to prevent restart during cleanup
      recognition.stop()
    }
  }, [isVoiceCommandListening, handleSnap, focusedPhotoId])

  const handleMakeVideoClick = () => {
    if (!focusedPhoto) return
    setVideoPrompt(focusedPhoto.prompt || '')
    setVideoPromptOpen(true)
  }

  const handleGenerateVideo = () => {
    if (focusedPhotoId) {
      makeVideo(focusedPhotoId, videoPrompt)
    }
    setVideoPromptOpen(false)
  }

  const handleApplyAvatar = () => {
    if (focusedPhotoId) {
      applyAvatarToPhoto(focusedPhotoId)
      setFocusedPhotoId(null)
    }
  }

  const getConfidenceColor = score => {
    // Score is 0 to 1. Map to HSL hue from 0 (red) to 120 (green).
    const hue = score * 120
    return `hsl(${hue}, 100%, 50%)`
  }

  if (!cameraStarted) {
    return <LandingPage onStart={handleStart} />
  }

  const finalGifUrl = gifUrl
  const finalGeneratedVideoUrl = generatedVideoUrl

  return (
    <main>
      <div
        className={c('video', {'live-filter-active': isLiveFilterActive})}
        ref={videoContainerRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {!stream && <p>One sec...</p>}
        <button
          className="close-camera-button"
          onClick={handleCloseCamera}
          title="Close Camera"
        >
          <span className="icon">close</span>
        </button>
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{transform: `scale(${zoom})`}}
        />
        {liveFilterOutputUrl && isLiveFilterActive && (
          <img
            src={liveFilterOutputUrl}
            className="live-filter-output"
            alt="AI Filter Preview"
          />
        )}
        <div className="face-boxes-container" ref={faceBoxContainerRef}>
          {detectedFaces.map((detection, i) => {
            const {box, score} = detection
            const confidenceColor = getConfidenceColor(score)
            return (
              <div
                key={i}
                className={c('face-box', {'is-avatar': isAvatarModeActive})}
                style={{
                  top: `${box.y}px`,
                  left: `${box.x}px`,
                  width: `${box.width}px`,
                  height: `${box.height}px`,
                  fontSize: `${box.height}px`,
                  '--confidence-color': confidenceColor,
                  '--confidence-percent': `'${(score * 100).toFixed(0)}%'`
                }}
              >
                {isAvatarModeActive && (
                  <span className="avatar-emoji">
                    {avatars[selectedAvatar]?.emoji || '😀'}
                  </span>
                )}
              </div>
            )
          })}
        </div>
        {flash && <div className="flash" />}

        {isModeSelectionOpen && (
          <div
            className="mode-selection-overlay"
            onClick={() => setModeSelectionOpen(false)}
          >
            <div
              className="mode-selection-modal"
              onClick={e => e.stopPropagation()}
            >
              <h2>Choose an Effect</h2>
              <div className="mode-grid">
                {Object.entries(modes).map(([key, {name, emoji}]) => (
                  <button
                    key={key}
                    className="mode-button"
                    onClick={() => handleModeSelect(key)}
                  >
                    <span className="emoji">{emoji}</span>
                    <p>{name}</p>
                  </button>
                ))}
                <button
                  className="mode-button"
                  onClick={() => handleModeSelect('custom')}
                >
                  <span className="emoji">✏️</span>
                  <p>Custom</p>
                </button>
              </div>
            </div>
          </div>
        )}

        {isCustomPromptOpen && (
          <div
            className="customPrompt"
            onKeyDown={e => e.key === 'Enter' && handleCustomSnap()}
          >
            <textarea
              ref={customPromptRef}
              value={customPrompt}
              onChange={e => setCustomPrompt(e.target.value)}
              placeholder="A photo of..."
              rows={1}
            />
            <button
              className={c('mic-button', {isListening})}
              onClick={() => {
                /* speech to text logic here */
              }}
            >
              <span className="icon">mic</span>
            </button>
          </div>
        )}

        {focusedPhotoId && (
          <div
            className="focusedPhoto"
            onClick={() => setFocusedPhotoId(null)}
          >
            <div onClick={e => e.stopPropagation()}>
              <div
                className={c('photo-display-wrapper', {
                  'has-vignette': focusedPhoto.adjustments?.vignette > 0
                })}
                style={{
                  '--vignette-strength': focusedPhoto.adjustments?.vignette || 0
                }}
              >
                <img
                  src={
                    focusedPhoto.hasUpscaled
                      ? imageData.upscaled[focusedPhoto.id]
                      : imageData.outputs[focusedPhoto.id]
                  }
                  alt={modes[focusedPhoto.mode]?.name || 'Custom'}
                  style={{filter: generateFilterString(focusedPhoto)}}
                />
              </div>
              {focusedPhoto.hasUpscaled && (
                <div className="upscaled-badge">HD</div>
              )}
              {focusedPhoto.isUpscaling && (
                <div className="video-loader">Upscaling...</div>
              )}
              {videoGenerationStatus?.id === focusedPhoto.id &&
                !generatedVideoUrl && (
                  <div className="video-loader">
                    {videoGenerationStatus.message}
                  </div>
                )}
              <div className="focused-photo-controls">
                <div className="control-tabs">
                  <button
                    className={c({active: activeControlTab === 'filters'})}
                    onClick={() => setActiveControlTab('filters')}
                  >
                    Filters
                  </button>
                  <button
                    className={c({active: activeControlTab === 'adjust'})}
                    onClick={() => setActiveControlTab('adjust')}
                  >
                    Adjust
                  </button>
                  <button
                    className={c({active: activeControlTab === 'actions'})}
                    onClick={() => setActiveControlTab('actions')}
                  >
                    Actions
                  </button>
                  <button
                    className={c({active: activeControlTab === 'save'})}
                    onClick={() => setActiveControlTab('save')}
                  >
                    Save
                  </button>
                </div>

                {activeControlTab === 'filters' && (
                  <div className="filterSelector">
                    <ul>
                      {Object.entries(filters).map(([key, {name}]) => (
                        <li key={key}>
                          <button
                            className={c({active: focusedPhoto.filter === key})}
                            onClick={() => setPhotoFilter(focusedPhotoId, key)}
                          >
                            {name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {activeControlTab === 'adjust' && (
                  <div className="adjustment-controls">
                    <div className="adjustment-item">
                      <label>
                        Brightness: {focusedPhoto.adjustments.brightness}%
                      </label>
                      <input
                        type="range"
                        min="0"
                        max="200"
                        value={focusedPhoto.adjustments.brightness}
                        onChange={e =>
                          setPhotoAdjustment(
                            focusedPhotoId,
                            'brightness',
                            Number(e.target.value)
                          )
                        }
                      />
                    </div>
                    <div className="adjustment-item">
                      <label>
                        Contrast: {focusedPhoto.adjustments.contrast}%
                      </label>
                      <input
                        type="range"
                        min="0"
                        max="200"
                        value={focusedPhoto.adjustments.contrast}
                        onChange={e =>
                          setPhotoAdjustment(
                            focusedPhotoId,
                            'contrast',
                            Number(e.target.value)
                          )
                        }
                      />
                    </div>
                    <div className="adjustment-item">
                      <label>
                        Saturation: {focusedPhoto.adjustments.saturation}%
                      </label>
                      <input
                        type="range"
                        min="0"
                        max="200"
                        value={focusedPhoto.adjustments.saturation}
                        onChange={e =>
                          setPhotoAdjustment(
                            focusedPhotoId,
                            'saturation',
                            Number(e.target.value)
                          )
                        }
                      />
                    </div>
                    <div className="adjustment-item">
                      <label>Hue: {focusedPhoto.adjustments.hue}°</label>
                      <input
                        type="range"
                        min="-180"
                        max="180"
                        value={focusedPhoto.adjustments.hue}
                        onChange={e =>
                          setPhotoAdjustment(
                            focusedPhotoId,
                            'hue',
                            Number(e.target.value)
                          )
                        }
                      />
                    </div>
                    <div className="adjustment-item">
                      <label>
                        Vignette: {focusedPhoto.adjustments.vignette}%
                      </label>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={focusedPhoto.adjustments.vignette}
                        onChange={e =>
                          setPhotoAdjustment(
                            focusedPhotoId,
                            'vignette',
                            Number(e.target.value)
                          )
                        }
                      />
                    </div>
                  </div>
                )}
                {activeControlTab === 'actions' && (
                  <div className="action-buttons">
                    <button
                      className="button makeVideoButton"
                      onClick={handleMakeVideoClick}
                      disabled={
                        videoGenerationStatus &&
                        videoGenerationStatus?.id !== focusedPhotoId
                      }
                    >
                      <span className="icon">movie</span> Make Video
                    </button>
                    <button
                      className="button apply-avatar-button"
                      onClick={handleApplyAvatar}
                    >
                      <span className="icon">face_retouching_natural</span> Apply
                      Avatar
                    </button>
                    <button
                      className="button upscale-button"
                      onClick={() => upscalePhoto(focusedPhotoId)}
                      disabled={
                        focusedPhoto.isUpscaling || focusedPhoto.hasUpscaled
                      }
                    >
                      <span className="icon">hd</span> Upscale
                    </button>
                  </div>
                )}

                {activeControlTab === 'save' && (
                  <div className="save-panel">
                    <div className="save-options">
                      <fieldset className="save-format-selector">
                        <legend>Format:</legend>
                        <div>
                          <input
                            type="radio"
                            id="jpeg"
                            name="format"
                            value="jpeg"
                            checked={saveOptions.format === 'jpeg'}
                            onChange={e =>
                              setSaveOptions(o => ({
                                ...o,
                                format: e.target.value
                              }))
                            }
                          />
                          <label htmlFor="jpeg">JPEG</label>
                        </div>
                        <div>
                          <input
                            type="radio"
                            id="png"
                            name="format"
                            value="png"
                            checked={saveOptions.format === 'png'}
                            onChange={e =>
                              setSaveOptions(o => ({
                                ...o,
                                format: e.target.value
                              }))
                            }
                          />
                          <label htmlFor="png">PNG</label>
                        </div>
                      </fieldset>
                      {saveOptions.format === 'jpeg' && (
                        <div className="save-quality-slider">
                          <label>Quality: {saveOptions.quality}%</label>
                          <input
                            type="range"
                            className="quality-slider"
                            min="1"
                            max="100"
                            value={saveOptions.quality}
                            onChange={e =>
                              setSaveOptions(o => ({
                                ...o,
                                quality: Number(e.target.value)
                              }))
                            }
                          />
                        </div>
                      )}
                    </div>
                    <button
                      className="button download-confirm-button"
                      onClick={handleDownload}
                    >
                      <span className="icon">download</span> Download
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {finalGeneratedVideoUrl && (
          <div
            className={c('video-player-container', {
              'is-playing': isVideoPlaying
            })}
          >
            <video
              ref={generatedVideoRef}
              src={finalGeneratedVideoUrl}
              playsInline
              loop={isVideoLooping}
              onClick={() => setIsVideoPlaying(p => !p)}
              onPlay={() => setIsVideoPlaying(true)}
              onPause={() => setIsVideoPlaying(false)}
            />
            <button
              className="circleBtn"
              title="Close Video"
              onClick={handleCloseVideo}
            >
              <span className="icon">close</span>
            </button>
            <div className="video-playback-controls">
              <button
                className="play-pause-button"
                onClick={() => setIsVideoPlaying(p => !p)}
              >
                <span className="icon">
                  {isVideoPlaying ? 'pause' : 'play_arrow'}
                </span>
              </button>
              <div className="option-item speed-slider-item">
                <label>Speed:</label>
                <input
                  type="range"
                  min="0.25"
                  max="2"
                  step="0.25"
                  value={videoPlaybackRate}
                  onChange={e => setVideoPlaybackRate(Number(e.target.value))}
                />
                <span>{videoPlaybackRate.toFixed(2)}x</span>
              </div>
              <div className="option-item toggle-option">
                <label htmlFor="loop-toggle">Loop</label>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    id="loop-toggle"
                    checked={isVideoLooping}
                    onChange={e => setIsVideoLooping(e.target.checked)}
                  />
                  <span className="slider"></span>
                </label>
              </div>
            </div>
          </div>
        )}

        {isBulkEditModalOpen && <BulkEditModal onClose={closeBulkEditModal} />}
        {isBatchSaveModalOpen && (
          <BatchSaveModal onClose={closeBatchSaveModal} />
        )}

        {isGifOptionsOpen && (
          <div className="gif-options-overlay" onClick={closeGifOptions}>
            <div
              className="gif-options-modal"
              onClick={e => e.stopPropagation()}
            >
              <h2>GIF Options</h2>
              <div className="option-item">
                <label>Frames per second: {gifGenOptions.fps}</label>
                <input
                  type="range"
                  min="1"
                  max="30"
                  step="1"
                  value={gifGenOptions.fps}
                  onChange={e =>
                    setGifGenOptions(o => ({...o, fps: Number(e.target.value)}))
                  }
                />
              </div>
              <div className="option-item toggle-option">
                <label htmlFor="gif-loop">Loop animation</label>
                <label className="toggle-switch">
                  <input
                    type="checkbox"
                    id="gif-loop"
                    checked={gifGenOptions.loop}
                    onChange={e =>
                      setGifGenOptions(o => ({...o, loop: e.target.checked}))
                    }
                  />
                  <span className="slider"></span>
                </label>
              </div>
              <div className="modal-actions">
                <button className="button" onClick={closeGifOptions}>
                  Cancel
                </button>
                <button
                  className="button"
                  onClick={() => makeGif(gifGenOptions)}
                >
                  Create GIF
                </button>
              </div>
            </div>
          </div>
        )}

        {isGifModalOpen && (
          <div className="gif-options-overlay" onClick={hideGif}>
            <div
              className="gif-options-modal gif-modal"
              onClick={e => e.stopPropagation()}
            >
              <h2>GIF Created!</h2>
              <img src={gifUrl} alt="Generated GIF" />
              <a href={gifUrl} download="VidAura.gif" className="button">
                <span className="icon">download</span> Download
              </a>
            </div>
          </div>
        )}

        {isVideoPromptOpen && (
          <div
            className="gif-options-overlay"
            onClick={() => setVideoPromptOpen(false)}
          >
            <div
              className="gif-options-modal"
              onClick={e => e.stopPropagation()}
            >
              <h2>Image-to-Video</h2>
              <p className="modal-description">
                Describe the animation you want to create from this image. Be
                descriptive for the best results!
              </p>
              <div className="video-prompt-input-container">
                <textarea
                  value={videoPrompt}
                  onChange={e => setVideoPrompt(e.target.value)}
                  placeholder="e.g., A gentle breeze rustles the leaves, sunlight dapples through the trees..."
                />
              </div>
              <div className="modal-actions">
                <button
                  className="button"
                  onClick={() => setVideoPromptOpen(false)}
                >
                  Cancel
                </button>
                <button className="button" onClick={handleGenerateVideo}>
                  Generate Video
                </button>
              </div>
            </div>
          </div>
        )}

        {finalGifUrl && gifInProgress && (
          <div className="gif-preview focusedPhoto">
            <div className="video-loader">Brewing your GIF... please wait.</div>
          </div>
        )}

        {finalGifUrl && !gifInProgress && (
          <div className="gif-preview focusedPhoto">
            <img src={finalGifUrl} alt="Your Awesome GIF" />
            <button
              className="dismiss-button circleBtn"
              onClick={hideGif}
              title="Dismiss GIF"
            >
              <span className="icon">close</span>
            </button>
            <div className="gif-preview-controls">
              <button className="button" onClick={openGifModal}>
                <span className="icon">open_in_new</span> Open & Save
              </button>
            </div>
          </div>
        )}

        <div className="videoControls">
          {isLiveFilterActive && (
            <AiFilterSelector
              activeFilter={activeLiveFilter}
              onSelectFilter={setLiveFilter}
            />
          )}

          <div className="captureControls">
            <button
              className="aspect-toggle"
              onClick={() => setCropMode(cropMode === 'full' ? 'square' : 'full')}
              title={`Aspect Ratio: ${cropMode}`}
            >
              <span className="icon">
                {cropMode === 'full' ? 'aspect_ratio' : 'crop_square'}
              </span>
            </button>
            <button
              className="upload-button"
              onClick={() => fileInputRef.current?.click()}
              title="Upload Photo"
            >
              <span className="icon">upload</span>
              <input
                type="file"
                ref={fileInputRef}
                accept="image/*"
                style={{display: 'none'}}
                onChange={handleFileUpload}
              />
            </button>
            <button
              className="shutter"
              onClick={
                isLiveFilterActive
                  ? handleLiveCapture
                  : () => setModeSelectionOpen(true)
              }
            >
              <span className="icon">camera</span>
            </button>
            <button
              className={c('voice-command-button', {
                isListening: isVoiceCommandListening
              })}
              onClick={toggleVoiceCommandListening}
              title="Toggle Voice Commands"
            >
              <span className="icon">mic</span>
            </button>
            <button
              className={c('live-filter-toggle', {
                isActive: isLiveFilterActive
              })}
              onClick={toggleLiveFilterMode}
              title="Toggle Live AI Filters"
            >
              <span className="icon">movie_filter</span>
            </button>
            <button
              className={c('avatar-toggle', {isActive: isAvatarModeActive})}
              onClick={toggleAvatarMode}
              title="Toggle Avatar Mode"
            >
              <span className="icon">face_retouching_natural</span>
            </button>
            <button
              className={c('face-detection-toggle', {
                isActive: isFaceDetectionActive
              })}
              onClick={toggleFaceDetection}
              title="Toggle Face Detection"
            >
              <span className="icon">face</span>
            </button>
          </div>
        </div>

        {zoom > 1 && (
          <div className="zoom-slider-container">
            <span className="icon">zoom_out</span>
            <div className="zoom-slider-wrapper">
              <input
                type="range"
                min="1"
                max="3"
                step="0.1"
                value={zoom}
                onChange={e => setZoom(Number(e.target.value))}
                className="zoom-slider"
              />
            </div>
            <span className="icon">zoom_in</span>
          </div>
        )}
      </div>

      <div className={c('results', {'selection-mode': isSelectionMode})}>
        <div className="gallery-controls">
          <div className="control-group">
            <label htmlFor="filter-select">Filter:</label>
            <select
              id="filter-select"
              value={galleryFilter}
              onChange={e => setGalleryFilter(e.target.value)}
            >
              <option value="all">All</option>
              {Object.entries(modes).map(([key, {name}]) => (
                <option key={key} value={key}>
                  {name}
                </option>
              ))}
              <option value="custom">Custom</option>
            </select>
          </div>
          <div className="control-group">
            <label htmlFor="sort-select">Sort:</label>
            <select
              id="sort-select"
              value={gallerySort}
              onChange={e => setGallerySort(e.target.value)}
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
            </select>
          </div>

          {isSelectionMode ? (
            <div className="selection-controls">
              <span>{selectedPhotoIds.length} selected</span>
              <div className="selection-actions">
                <button
                  className="button makeGif"
                  title="Make GIF"
                  onClick={openGifOptions}
                >
                  <span className="icon">gif_box</span>
                </button>
                <button
                  className="button"
                  title="Bulk Edit"
                  onClick={openBulkEditModal}
                >
                  <span className="icon">edit</span>
                </button>
                <button
                  className="button batch-save"
                  title="Batch Save"
                  onClick={openBatchSaveModal}
                >
                  <span className="icon">download</span>
                </button>
                <button
                  className="button delete-selected"
                  title="Delete Selected"
                  onClick={deleteSelectedPhotos}
                >
                  <span className="icon">delete</span>
                </button>
              </div>
              <button className="button" onClick={exitSelectionMode}>
                Cancel
              </button>
            </div>
          ) : (
            <div className="results-actions">
              <button
                className="button"
                onClick={enterSelectionMode}
                disabled={photos.length === 0}
              >
                <span className="icon">select_all</span> Select
              </button>
            </div>
          )}
        </div>

        <ul>
          {displayedPhotos.length > 0 ? (
            displayedPhotos.map(photo => (
              <li
                key={photo.id}
                className={c({
                  isBusy: photo.isBusy,
                  'video-generating': photo.isVideoGenerating,
                  selected: selectedPhotoIds.includes(photo.id)
                })}
              >
                <div
                  className="photo"
                  onClick={() => {
                    if (isSelectionMode) {
                      togglePhotoSelection(photo.id)
                    } else if (!photo.isBusy) {
                      setFocusedPhotoId(photo.id)
                    }
                  }}
                >
                  <img
                    src={imageData.outputs[photo.id] || imageData.inputs[photo.id]}
                    alt={modes[photo.mode]?.name || 'Custom'}
                    style={{filter: generateFilterString(photo)}}
                  />
                  {photo.isVideoGenerating && (
                    <div className="video-status-overlay">Creating Video...</div>
                  )}
                </div>
                {!photo.isBusy && (
                  <span className="emoji">
                    {modes[photo.mode]?.emoji || '✏️'}
                  </span>
                )}
                <button
                  className="deleteBtn circleBtn"
                  onClick={() => deletePhoto(photo.id)}
                >
                  <span className="icon">delete</span>
                </button>
              </li>
            ))
          ) : (
            <li className="empty">
              <span className="icon" style={{fontSize: '32px'}}>
                photo_camera
              </span>
              <p>Your gallery is empty</p>
              Take a photo to get started!
            </li>
          )}
        </ul>
      </div>
    </main>
  )
}