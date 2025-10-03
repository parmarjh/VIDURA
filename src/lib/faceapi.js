/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import * as faceapi from 'face-api.js'

let modelsLoaded = false

export async function loadModels() {
  if (modelsLoaded) {
    return
  }
  const MODEL_URL = 'https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js/weights'
  try {
    await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL)
    modelsLoaded = true
    console.log('Face detection models loaded successfully.')
  } catch (error) {
    console.error('Error loading face detection models:', error)
  }
}

export default faceapi