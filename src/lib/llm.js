/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import {GoogleGenAI, Modality} from '@google/genai'
import {limitFunction} from 'p-limit'

const timeoutMs = 123_333
const maxRetries = 5
const baseDelay = 1_233
const ai = new GoogleGenAI({apiKey: process.env.API_KEY})

export default limitFunction(
  async ({model, prompt, inputFile, signal}) => {
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('timeout')), timeoutMs)
        )

        const parts = [
          {text: prompt},
          ...(inputFile
            ? [
                {
                  inlineData: {
                    data: inputFile.split(',')[1],
                    mimeType: 'image/jpeg'
                  }
                }
              ]
            : [])
        ]

        const modelPromise = ai.models.generateContent(
          {
            model,
            config: {
              responseModalities: [Modality.TEXT, Modality.IMAGE],
              safetySettings
            },
            contents: {parts}
          },
          {signal}
        )

        const response = await Promise.race([modelPromise, timeoutPromise])

        if (!response.candidates || response.candidates.length === 0) {
          throw new Error('No candidates in response')
        }

        const inlineDataPart = response.candidates[0].content.parts.find(
          p => p.inlineData
        )
        if (!inlineDataPart) {
          throw new Error('No inline data found in response')
        }

        return 'data:image/png;base64,' + inlineDataPart.inlineData.data
      } catch (error) {
        if (signal?.aborted || error.name === 'AbortError') {
          return
        }

        if (attempt === maxRetries - 1) {
          throw error
        }

        const delay = baseDelay * 2 ** attempt
        await new Promise(res => setTimeout(res, delay))
        console.warn(
          `Attempt ${attempt + 1} failed, retrying after ${delay}ms...`
        )
      }
    }
  },
  {concurrency: 2}
)

export const upscaleImage = limitFunction(
  async ({inputFile, signal}) => {
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('timeout')), timeoutMs)
        )

        const parts = [
          {
            text: 'Upscale this image to 2x its original resolution, significantly enhancing details and clarity without adding new elements or changing the artistic style.'
          },
          {
            inlineData: {
              data: inputFile.split(',')[1],
              mimeType: 'image/jpeg'
            }
          }
        ]

        const modelPromise = ai.models.generateContent(
          {
            model: 'gemini-2.5-flash-image-preview',
            config: {
              responseModalities: [Modality.TEXT, Modality.IMAGE],
              safetySettings
            },
            contents: {parts}
          },
          {signal}
        )

        const response = await Promise.race([modelPromise, timeoutPromise])

        if (!response.candidates || response.candidates.length === 0) {
          throw new Error('No candidates in response')
        }

        const inlineDataPart = response.candidates[0].content.parts.find(
          p => p.inlineData
        )
        if (!inlineDataPart) {
          throw new Error('No inline data found in response')
        }

        return 'data:image/png;base64,' + inlineDataPart.inlineData.data
      } catch (error) {
        if (signal?.aborted || error.name === 'AbortError') {
          return
        }

        if (attempt === maxRetries - 1) {
          throw error
        }

        const delay = baseDelay * 2 ** attempt
        await new Promise(res => setTimeout(res, delay))
        console.warn(
          `Attempt ${
            attempt + 1
          } for upscaling failed, retrying after ${delay}ms...`
        )
      }
    }
  },
  {concurrency: 2}
)

export const generateVideo = limitFunction(
  async ({prompt, image, onProgress}) => {
    let operation = await ai.models.generateVideos({
      model: 'veo-2.0-generate-001',
      prompt,
      image: {
        imageBytes: image.split(',')[1],
        mimeType: 'image/jpeg'
      },
      config: {
        numberOfVideos: 1
      }
    })

    const messages = [
      'Consulting the digital muses...',
      'Weaving motion into your masterpiece...',
      'Giving life to your static image...',
      'Choreographing a pixel ballet...',
      'Rendering your vision, frame by frame...',
      'The magic is almost complete!'
    ]
    let messageIndex = 0

    while (!operation.done) {
      onProgress(messages[messageIndex % messages.length])
      messageIndex++
      await new Promise(resolve => setTimeout(resolve, 10000))
      operation = await ai.operations.getVideosOperation({operation})
    }

    const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri
    if (!downloadLink) {
      throw new Error('Video generation failed or returned no link.')
    }

    const response = await fetch(`${downloadLink}&key=${process.env.API_KEY}`)
    const videoBlob = await response.blob()
    return URL.createObjectURL(videoBlob)
  },
  {concurrency: 1}
)

const safetySettings = [
  'HARM_CATEGORY_HATE_SPEECH',
  'HARM_CATEGORY_SEXUALLY_EXPLICIT',
  'HARM_CATEGORY_DANGEROUS_CONTENT',
  'HARM_CATEGORY_HARASSMENT'
].map(category => ({category, threshold: 'BLOCK_NONE'}))
