/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
// import {GIFEncoder, quantize, applyPalette} from 'gifenc'
import {GIFEncoder, quantize, applyPalette} from 'https://unpkg.com/gifenc'
import useStore from './store'
import imageData from './imageData'
import gen, {generateVideo, upscaleImage} from './llm'
import modes from './modes'
import avatars from './avatars'

const get = useStore.getState
const set = useStore.setState
const gifSize = 512
const model = 'gemini-2.5-flash-image-preview'

const filters = {
  none: {name: 'None', value: 'none'},
  sepia: {name: 'Sepia', value: 'sepia(1)'},
  grayscale: {name: 'B&W', value: 'grayscale(1)'},
  vintage: {
    name: 'Vintage',
    value: 'sepia(0.6) contrast(0.9) brightness(1.1) saturate(1.2)'
  },
  invert: {name: 'Invert', value: 'invert(1)'},
  saturate: {name: 'Saturate', value: 'saturate(2)'},
  cool: {
    name: 'Cool',
    value: 'contrast(1.1) brightness(1.1) saturate(1.5) hue-rotate(-20deg)'
  },
  warm: {name: 'Warm', value: 'sepia(0.4) saturate(1.5) contrast(1.1)'}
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

export const init = () => {
  if (get().didInit) {
    return
  }

  set(state => {
    state.didInit = true
  })
}

const createAndGeneratePhoto = async (b64, mode, promptOverride) => {
  const id = crypto.randomUUID()
  const {customPrompt} = get()
  const prompt =
    promptOverride ?? (mode === 'custom' ? customPrompt : modes[mode].prompt)
  imageData.inputs[id] = b64

  set(state => {
    state.photos.unshift({
      id,
      mode: mode,
      prompt,
      createdAt: Date.now(),
      isBusy: true,
      filter: 'none',
      adjustments: {
        brightness: 100,
        contrast: 100,
        saturation: 100,
        hue: 0,
        vignette: 0
      },
      isUpscaling: false,
      hasUpscaled: false,
      isVideoGenerating: false
    })
  })

  const result = await gen({
    model,
    prompt,
    inputFile: b64
  })

  imageData.outputs[id] = result

  set(state => {
    state.photos = state.photos.map(photo =>
      photo.id === id ? {...photo, isBusy: false} : photo
    )
  })
}

export const snapPhoto = async (b64, mode) => {
  await createAndGeneratePhoto(b64, mode)
}

export const uploadPhoto = async (b64, mode) => {
  await createAndGeneratePhoto(b64, mode)
}

export const deletePhoto = id => {
  set(state => {
    state.photos = state.photos.filter(photo => photo.id !== id)
  })

  delete imageData.inputs[id]
  delete imageData.outputs[id]
  delete imageData.upscaled[id]
}

export const setCropMode = mode =>
  set(state => {
    state.cropMode = mode
  })

export const setZoom = zoom =>
  set(state => {
    state.zoom = zoom
  })

const processImageToCanvas = async (base64Data, size) => {
  const img = new Image()
  await new Promise((resolve, reject) => {
    img.onload = resolve
    img.onerror = reject
    img.src = base64Data
  })

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  canvas.width = size
  canvas.height = size

  const imgAspect = img.width / img.height
  const canvasAspect = 1

  let drawWidth
  let drawHeight
  let drawX
  let drawY

  if (imgAspect > canvasAspect) {
    drawHeight = size
    drawWidth = drawHeight * imgAspect
    drawX = (size - drawWidth) / 2
    drawY = 0
  } else {
    drawWidth = size
    drawHeight = drawWidth / imgAspect
    drawX = 0
    drawY = (size - drawHeight) / 2
  }

  ctx.clearRect(0, 0, size, size)
  ctx.drawImage(img, drawX, drawY, drawWidth, drawHeight)

  return ctx.getImageData(0, 0, size, size)
}

const addFrameToGif = (gif, imageData, size, delay) => {
  const palette = quantize(imageData.data, 256)
  const indexed = applyPalette(imageData.data, palette)

  gif.writeFrame(indexed, size, size, {
    palette,
    delay
  })
}

export const makeGif = async ({fps, loop}) => {
  const delay = 1000 / fps

  set(state => {
    state.gifInProgress = true
    state.isGifOptionsOpen = false
  })

  try {
    const {photos, selectedPhotoIds} = get()
    const gif = new GIFEncoder({repeat: loop ? 0 : -1})
    const selectedPhotos = photos
      .filter(photo => selectedPhotoIds.includes(photo.id) && !photo.isBusy)
      .reverse()

    for (const photo of selectedPhotos) {
      const inputImageData = await processImageToCanvas(
        imageData.inputs[photo.id],
        gifSize
      )
      addFrameToGif(gif, inputImageData, gifSize, delay)

      const outputImageData = await processImageToCanvas(
        imageData.outputs[photo.id],
        gifSize
      )
      addFrameToGif(gif, outputImageData, gifSize, delay)
    }

    gif.finish()

    const gifUrl = URL.createObjectURL(
      new Blob([gif.buffer], {type: 'image/gif'})
    )

    set(state => {
      state.gifUrl = gifUrl
    })
  } catch (error) {
    console.error('Error creating GIF:', error)
  } finally {
    set(state => {
      state.gifInProgress = false
    })
    exitSelectionMode()
  }
}

export const hideGif = () =>
  set(state => {
    state.gifUrl = null
    state.isGifModalOpen = false
  })

export const openGifModal = () => {
  set(state => {
    state.isGifModalOpen = true
  })
}

export const setCustomPrompt = prompt =>
  set(state => {
    state.customPrompt = prompt
  })

export const setPhotoFilter = (id, filter) => {
  set(state => {
    const photo = state.photos.find(p => p.id === id)
    if (photo) {
      photo.filter = filter
    }
  })
}

export const setPhotoAdjustment = (id, adjustment, value) => {
  set(state => {
    const photo = state.photos.find(p => p.id === id)
    if (photo) {
      photo.adjustments[adjustment] = value
    }
  })
}

export const setListening = isListening =>
  set(state => {
    state.isListening = isListening
  })

export const toggleVoiceCommandListening = () =>
  set(state => {
    state.isVoiceCommandListening = !state.isVoiceCommandListening
  })

export const makeVideo = async (id, customVideoPrompt) => {
  const photo = get().photos.find(p => p.id === id)
  if (!photo) return

  const promptForVideo = customVideoPrompt || photo.prompt

  // Ensure we have a prompt before proceeding
  if (!promptForVideo) {
    console.warn('Attempted to generate video without a prompt.')
    return
  }

  const image = photo.hasUpscaled
    ? imageData.upscaled[id]
    : imageData.outputs[id] || imageData.inputs[id]

  set(state => {
    const p = state.photos.find(p => p.id === id)
    if (p) p.isVideoGenerating = true
    state.videoGenerationStatus = {id, message: 'Starting video generation...'}
    state.generatedVideoUrl = null
  })

  try {
    const videoUrl = await generateVideo({
      prompt: promptForVideo,
      image: image,
      onProgress: message => {
        set(state => {
          if (state.videoGenerationStatus?.id === id) {
            state.videoGenerationStatus.message = message
          }
        })
      }
    })
    set(state => {
      state.videoGenerationStatus = null
      state.generatedVideoUrl = videoUrl
    })
  } catch (e) {
    console.error('Video generation failed', e)
    set(state => {
      state.videoGenerationStatus = {
        id,
        message: 'Sorry, video creation failed.'
      }
    })
  } finally {
    set(state => {
      const p = state.photos.find(p => p.id === id)
      if (p) p.isVideoGenerating = false
    })
  }
}

export const hideVideo = () =>
  set(state => {
    state.generatedVideoUrl = null
    state.videoGenerationStatus = null
  })

export const enterSelectionMode = () => {
  set(state => {
    state.isSelectionMode = true
    state.selectedPhotoIds = []
  })
}

export const exitSelectionMode = () => {
  set(state => {
    state.isSelectionMode = false
    state.selectedPhotoIds = []
  })
}

export const togglePhotoSelection = id => {
  set(state => {
    const index = state.selectedPhotoIds.indexOf(id)
    if (index > -1) {
      state.selectedPhotoIds.splice(index, 1)
    } else {
      state.selectedPhotoIds.push(id)
    }
  })
}

export const openGifOptions = () => {
  set(state => {
    state.isGifOptionsOpen = true
  })
}

export const closeGifOptions = () => {
  set(state => {
    state.isGifOptionsOpen = false
  })
}

export const upscalePhoto = async id => {
  const photo = get().photos.find(p => p.id === id)
  if (!photo || photo.isBusy || photo.isUpscaling || photo.hasUpscaled) {
    return
  }

  set(state => {
    const p = state.photos.find(p => p.id === id)
    if (p) p.isUpscaling = true
  })

  try {
    const result = await upscaleImage({
      inputFile: imageData.outputs[id]
    })
    imageData.upscaled[id] = result

    set(state => {
      const p = state.photos.find(p => p.id === id)
      if (p) {
        p.isUpscaling = false
        p.hasUpscaled = true
      }
    })
  } catch (error) {
    console.error('Upscaling failed:', error)
    set(state => {
      const p = state.photos.find(p => p.id === id)
      if (p) p.isUpscaling = false
    })
  }
}

export const openBulkEditModal = () => {
  set(state => {
    state.isBulkEditModalOpen = true
  })
}

export const closeBulkEditModal = () => {
  set(state => {
    state.isBulkEditModalOpen = false
  })
}

export const applyFilterToSelected = filter => {
  const {selectedPhotoIds} = get()
  selectedPhotoIds.forEach(id => setPhotoFilter(id, filter))
}

export const applyAdjustmentToSelected = (adjustment, value) => {
  const {selectedPhotoIds} = get()
  selectedPhotoIds.forEach(id => setPhotoAdjustment(id, adjustment, value))
}

export const deleteSelectedPhotos = () => {
  const {selectedPhotoIds} = get()
  selectedPhotoIds.forEach(id => deletePhoto(id))
  exitSelectionMode()
}

export const openBatchSaveModal = () => {
  set(state => {
    state.isBatchSaveModalOpen = true
  })
}

export const closeBatchSaveModal = () => {
  set(state => {
    state.isBatchSaveModalOpen = false
  })
}

export const batchSavePhotos = async options => {
  const {photos, selectedPhotoIds} = get()
  const selectedPhotos = photos.filter(p => selectedPhotoIds.includes(p.id))

  closeBatchSaveModal()

  for (const [index, photo] of selectedPhotos.entries()) {
    const url = photo.hasUpscaled
      ? imageData.upscaled[photo.id]
      : imageData.outputs[photo.id]

    const tempCanvas = document.createElement('canvas')
    const tempCtx = tempCanvas.getContext('2d')
    const img = new Image()
    img.crossOrigin = 'anonymous'

    await new Promise(resolve => {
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

        const format = options.format
        const quality = options.quality / 100
        const dataUrl = tempCanvas.toDataURL(`image/${format}`, quality)

        const a = document.createElement('a')
        a.href = dataUrl
        a.download = `VidAura-${photo.mode}-${index + 1}.${format}`
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        resolve()
      }
      img.src = url
    })

    // Add a small delay between downloads
    if (index < selectedPhotos.length - 1) {
      await new Promise(res => setTimeout(res, 500))
    }
  }
}

export const toggleAvatarMode = () =>
  set(state => {
    state.isAvatarModeActive = !state.isAvatarModeActive
  })

export const toggleFaceDetection = () =>
  set(state => {
    state.isFaceDetectionActive = !state.isFaceDetectionActive
  })

export const exitAvatarMode = () =>
  set(state => {
    state.isAvatarModeActive = false
  })

export const setSelectedAvatar = avatar =>
  set(state => {
    state.selectedAvatar = avatar
  })

export const applyAvatarToPhoto = async photoId => {
  const {selectedAvatar} = get()
  const photo = get().photos.find(p => p.id === photoId)
  if (!photo) return

  const b64 = imageData.inputs[photoId]
  if (!b64) {
    console.error('Original input image not found for photo:', photoId)
    return
  }

  const avatar = avatars[selectedAvatar]
  if (!avatar) {
    console.error('Selected avatar not found:', selectedAvatar)
    return
  }

  const prompt = `Replace the face of the person in the photo with a realistic, 3D version of the ${avatar.name} emoji (${avatar.emoji}). Match the lighting, shadows, and overall style of the original photo.`

  await createAndGeneratePhoto(b64, 'custom', prompt)
}

export const setGalleryFilter = filter =>
  set(state => {
    state.galleryFilter = filter
  })

export const setGallerySort = sort =>
  set(state => {
    state.gallerySort = sort
  })

export const toggleLiveFilterMode = () =>
  set(state => {
    state.isLiveFilterActive = !state.isLiveFilterActive
    // Reset on deactivation
    if (!state.isLiveFilterActive) {
      state.activeLiveFilter = 'none'
      state.liveFilterOutputUrl = null
      state.liveFilterInputUrl = null
    }
  })

export const setLiveFilter = filter =>
  set(state => {
    state.activeLiveFilter = filter
    // Reset output when filter changes
    state.liveFilterOutputUrl = null
    state.liveFilterInputUrl = null
  })

export const setLiveFilterOutput = (inputUrl, outputUrl) => {
  set(state => {
    state.liveFilterInputUrl = inputUrl
    state.liveFilterOutputUrl = outputUrl
  })
}

export const saveLiveFilterFrame = () => {
  const {liveFilterInputUrl, liveFilterOutputUrl, activeLiveFilter} = get()
  if (!liveFilterInputUrl || !liveFilterOutputUrl || activeLiveFilter === 'none')
    return

  const id = crypto.randomUUID()
  const prompt = modes[activeLiveFilter]?.prompt || 'Custom'
  imageData.inputs[id] = liveFilterInputUrl
  imageData.outputs[id] = liveFilterOutputUrl

  set(state => {
    state.photos.unshift({
      id,
      mode: activeLiveFilter,
      prompt,
      createdAt: Date.now(),
      isBusy: false, // Already generated
      filter: 'none',
      adjustments: {
        brightness: 100,
        contrast: 100,
        saturation: 100,
        hue: 0,
        vignette: 0
      },
      isUpscaling: false,
      hasUpscaled: false,
      isVideoGenerating: false
    })
  })
}

init()