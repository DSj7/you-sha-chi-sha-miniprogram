const MAX_IMAGE_BYTES = 4 * 1024 * 1024
const MAX_IMAGE_WIDTH = 4096
const MAX_IMAGE_HEIGHT = 4096
const MAX_IMAGE_PIXELS = 12 * 1000 * 1000

function detectMime(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg'
  }

  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'image/png'
  }

  if (buffer.length >= 12 && buffer.slice(0, 4).toString('ascii') === 'RIFF' && buffer.slice(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp'
  }

  return ''
}

function pngSize(buffer) {
  if (buffer.length < 24) {
    return null
  }

  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20)
  }
}

function jpegSize(buffer) {
  let offset = 2

  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      return null
    }

    const marker = buffer[offset + 1]
    const length = buffer.readUInt16BE(offset + 2)

    if (length < 2) {
      return null
    }

    if (
      marker === 0xc0
      || marker === 0xc1
      || marker === 0xc2
      || marker === 0xc3
      || marker === 0xc5
      || marker === 0xc6
      || marker === 0xc7
      || marker === 0xc9
      || marker === 0xca
      || marker === 0xcb
      || marker === 0xcd
      || marker === 0xce
      || marker === 0xcf
    ) {
      return {
        height: buffer.readUInt16BE(offset + 5),
        width: buffer.readUInt16BE(offset + 7)
      }
    }

    offset += 2 + length
  }

  return null
}

function webpSize(buffer) {
  if (buffer.length < 30) {
    return null
  }

  const chunkType = buffer.slice(12, 16).toString('ascii')

  if (chunkType === 'VP8X') {
    return {
      width: 1 + buffer.readUIntLE(24, 3),
      height: 1 + buffer.readUIntLE(27, 3)
    }
  }

  if (chunkType === 'VP8 ' && buffer.length >= 30) {
    return {
      width: buffer.readUInt16LE(26) & 0x3fff,
      height: buffer.readUInt16LE(28) & 0x3fff
    }
  }

  if (chunkType === 'VP8L' && buffer.length >= 25) {
    const bits = buffer.readUInt32LE(21)
    return {
      width: (bits & 0x3fff) + 1,
      height: ((bits >> 14) & 0x3fff) + 1
    }
  }

  return null
}

function imageSize(buffer, mime) {
  if (mime === 'image/png') {
    return pngSize(buffer)
  }

  if (mime === 'image/jpeg') {
    return jpegSize(buffer)
  }

  if (mime === 'image/webp') {
    return webpSize(buffer)
  }

  return null
}

function assertImageSize(buffer, mime) {
  const size = imageSize(buffer, mime)

  if (!size || size.width <= 0 || size.height <= 0) {
    throw new Error('INVALID_INPUT')
  }

  if (
    size.width > MAX_IMAGE_WIDTH
    || size.height > MAX_IMAGE_HEIGHT
    || size.width * size.height > MAX_IMAGE_PIXELS
  ) {
    throw new Error('INVALID_INPUT')
  }
}

function toDataUrl(buffer) {
  const mime = detectMime(buffer)

  if (!mime || buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    throw new Error('INVALID_INPUT')
  }

  assertImageSize(buffer, mime)

  return `data:${mime};base64,${buffer.toString('base64')}`
}

async function prepareRecognizeImage(cloud, event) {
  if (event.imageFileId) {
    if (!String(event.imageFileId).startsWith('cloud://')) {
      throw new Error('INVALID_INPUT')
    }

    const result = await cloud.downloadFile({
      fileID: event.imageFileId
    })
    return toDataUrl(result.fileContent)
  }

  return ''
}

module.exports = {
  prepareRecognizeImage,
  detectMime,
  imageSize,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_WIDTH,
  MAX_IMAGE_HEIGHT,
  MAX_IMAGE_PIXELS
}
