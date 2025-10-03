/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import 'immer'
import {create} from 'zustand'
import {immer} from 'zustand/middleware/immer'
import {createSelectorFunctions} from 'auto-zustand-selectors-hook'
import modes from './modes'

export default createSelectorFunctions(
  create(
    immer(() => ({
      didInit: false,
      photos: [],
      activeMode: Object.keys(modes)[0],
      cropMode: 'square',
      gifInProgress: false,
      gifUrl: null,
      customPrompt: '',
      zoom: 1,
      isListening: false,
      isVoiceCommandListening: false,
      videoGenerationStatus: null, // { id, message }
      generatedVideoUrl: null,
      isSelectionMode: false,
      selectedPhotoIds: [],
      isGifOptionsOpen: false,
      isGifModalOpen: false,
      isBulkEditModalOpen: false,
      isBatchSaveModalOpen: false,
      isAvatarModeActive: false,
      selectedAvatar: 'smiley',
      isFaceDetectionActive: true,
      galleryFilter: 'all',
      gallerySort: 'newest',
      isLiveFilterActive: false,
      activeLiveFilter: 'none',
      liveFilterOutputUrl: null,
      liveFilterInputUrl: null
    }))
  )
)
