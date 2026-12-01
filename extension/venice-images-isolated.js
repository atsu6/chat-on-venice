/* Generated from venice-images.js by scripts/prepare-venice-images.mjs. Do not edit. */
/* Same bounded image contract in MAIN and the isolated panel; no file/network authority. */
(() => {
  'use strict';
  if (location.origin !== 'https://venice.ai' || window.__cosVeniceImages) return;
  const MAX_BYTES = 700000, MAX_PIXELS = 4000000;
  function validate(images = []) {
    if (!Array.isArray(images) || images.length > 1) throw new Error('VENICE_IMAGE_LIMIT');
    return images.map(image => {
      if (!image || image.mimeType !== 'image/png' || typeof image.data !== 'string' || image.data.length > Math.ceil(MAX_BYTES / 3) * 4 ||
          !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(image.data)) throw new Error('VENICE_IMAGE_INVALID');
      const bytes = atob(image.data);
      if (bytes.length < 33 || bytes.length > MAX_BYTES || bytes.slice(0, 8) !== '\x89PNG\r\n\x1a\n' || bytes.slice(12, 16) !== 'IHDR') throw new Error('VENICE_IMAGE_INVALID');
      const uint = at => (bytes.charCodeAt(at) * 16777216 + bytes.charCodeAt(at + 1) * 65536 + bytes.charCodeAt(at + 2) * 256 + bytes.charCodeAt(at + 3));
      const width = uint(16), height = uint(20);
      if (!width || !height || width > 4096 || height > 4096 || width * height > MAX_PIXELS) throw new Error('VENICE_IMAGE_DIMENSIONS');
      const name = typeof image.name === 'string' ? image.name.replace(/[\\/\x00-\x1f]/g, '_').slice(0, 100) : 'observation.png';
      return { name: name || 'image.png', mimeType: 'image/png', data: image.data, width, height, bytes: bytes.length };
    });
  }
  function fromResult(value) {
    if (!value?.result?.content) return [];
    return validate(value.result.content.filter(part => part.type === 'image').map((part, index) => ({ ...part, name: `observation-${index + 1}.png` })));
  }
  function textOnly(value) {
    if (!value || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(textOnly);
    if (value.type === 'image') return { type: 'image', mimeType: value.mimeType, attachment: 'PNG supplied separately through the UI; not text.' };
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, textOnly(child)]));
  }
  window.__cosVeniceImages = Object.freeze({ validate, fromResult, textOnly, MAX_BYTES, MAX_PIXELS });
})();
