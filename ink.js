// Drawing, typesetting and export. The same renderer is used for preview and files.
const Ink = (() => {
  const formats = {
    a4: { width: 794, height: 1123, points: [595.28, 841.89], label: 'A4 · 210 × 297 mm' },
    letter: { width: 816, height: 1056, points: [612, 792], label: 'US Letter · 8.5 × 11 in' }
  };
  const pad = { width: 560, height: 238, top: 50, middle: 96, baseline: 168, bottom: 207 };
  const maxVariants = 16;
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  const measure = document.createElement('canvas').getContext('2d');
  const font = size => size + 'px Kalam, "Ink Free", "Segoe Print", cursive';
  const graphemes = text => segmenter ? Array.from(segmenter.segment(text), item => item.segment) : Array.from(text);
  const isWhitespace = glyph => /^\s+$/u.test(glyph);

  function bounds(strokes) {
    let left = Infinity;
    let right = -Infinity;
    for (const stroke of strokes) {
      for (const [x] of stroke) {
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
    }
    return { left, right };
  }

  function smoothStroke(stroke) {
    let start = stroke[0];
    const points = [start];
    for (let index = 1; index < stroke.length; index++) {
      const control = stroke[index];
      const next = stroke[index + 1] ?? control;
      const end = [
        (control[0] + next[0]) / 2,
        (control[1] + next[1]) / 2,
        ((control[2] ?? .5) + (next[2] ?? .5)) / 2
      ];
      const steps = Math.max(1, Math.ceil((Math.hypot(control[0] - start[0], control[1] - start[1]) +
        Math.hypot(end[0] - control[0], end[1] - control[1])) / 2.8));
      for (let step = 1; step <= steps; step++) {
        const t = step / steps;
        const a = (1 - t) ** 2;
        const b = 2 * t * (1 - t);
        const c = t ** 2;
        points.push([
          a * start[0] + b * control[0] + c * end[0],
          a * start[1] + b * control[1] + c * end[1],
          a * (start[2] ?? .5) + b * (control[2] ?? .5) + c * end[2]
        ]);
      }
      start = end;
    }
    return points;
  }

  function inkShape(strokes) {
    const outline = new Path2D();
    function dot(x, y, radius) {
      outline.moveTo(x + radius, y);
      outline.arc(x, y, radius, 0, Math.PI * 2);
    }
    for (const stroke of strokes) {
      if (!stroke.length) continue;
      const points = smoothStroke(stroke);
      if (points.length === 1) {
        const [x, y, pressure = .5] = points[0];
        dot(x, y, 1.3 + .85 * pressure);
        continue;
      }
      let pressure = points[0][2] ?? .5;
      let normal = [0, -1];
      let radius = 0;
      const lower = [];
      for (const [index, [x, y, force = .5]] of points.entries()) {
        const previous = points[Math.max(0, index - 1)];
        const next = points[Math.min(points.length - 1, index + 1)];
        const dx = next[0] - previous[0];
        const dy = next[1] - previous[1];
        const length = Math.hypot(dx, dy);
        if (length > .001) normal = [dy / length, -dx / length];
        pressure = pressure * .57 + force * .43;
        const taper = .78 + .22 * Math.min(1, index / 4, (points.length - 1 - index) / 5);
        const direction = length ? .92 + .16 * Math.abs(dy / length) : 1;
        radius = (1.18 + 1.42 * pressure) * taper * direction;
        const offsetX = radius * normal[0];
        const offsetY = radius * normal[1];
        if (index === 0) {
          dot(x, y, radius);
          outline.moveTo(x + offsetX, y + offsetY);
        } else {
          outline.lineTo(x + offsetX, y + offsetY);
        }
        lower.push([x - offsetX, y - offsetY]);
      }
      for (let index = lower.length - 1; index >= 0; index--) outline.lineTo(...lower[index]);
      outline.closePath();
      const [x, y] = points.at(-1);
      dot(x, y, radius);
    }
    return outline;
  }

  function strokeSample(ctx, strokes) {
    ctx.fill(inkShape(strokes));
  }

  function randomGenerator(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let n = Math.imul(state ^ state >>> 15, 1 | state);
      n ^= n + Math.imul(n ^ n >>> 7, 61 | n);
      return ((n ^ n >>> 14) >>> 0) / 4294967296;
    };
  }

  function layout(draft, options, samples) {
    const format = formats[options.format];
    const size = options.size;
    const letterSpacing = Number.isFinite(options.letterSpacing) ? options.letterSpacing : .24;
    const wordSpacing = Number.isFinite(options.wordSpacing) ? options.wordSpacing : .68;
    const personalScale = 148;
    const margin = 78;
    const firstBaseline = Math.max(106, 66 + size);
    const lineHeight = size * options.spacing;
    const maxWidth = format.width - margin * 2;
    const maxLines = Math.max(1, Math.floor((format.height - 68 - size * .37 - firstBaseline) / lineHeight) + 1);
    const pages = [[]];
    const variants = options.style === 'personal' ? samples : {};
    const usedVariants = new Map();
    const fallbackWidths = new Map();
    const sampleBounds = new WeakMap();
    const missing = new Set();
    const random = randomGenerator(options.seed);
    const variation = options.variation / 100;
    measure.font = font(size);
    let line = [];
    let width = 0;
    let gap = 0;
    let wordSlant = 0;
    let wordLift = 0;

    function newLine() {
      if (pages[pages.length - 1].length === maxLines) pages.push([]);
      pages[pages.length - 1].push(line);
      line = [];
      width = 0;
      gap = 0;
    }

    function createGlyph(char) {
      if (isWhitespace(char)) return { char, advance: size * wordSpacing, offset: 0, tilt: 0, scale: 1 };
      const choices = Object.hasOwn(variants, char) ? variants[char] : [];
      let sample;
      let left = 0;
      let advance;
      if (choices.length) {
        let index = 0;
        if (variation > 0) {
          const previous = usedVariants.get(char);
          if (previous !== undefined && choices.length > 1) {
            index = Math.floor(random() * (choices.length - 1));
            if (index >= previous) index++;
          } else {
            index = Math.floor(random() * choices.length);
          }
        }
        usedVariants.set(char, index);
        sample = choices[index];
        if (!sampleBounds.has(sample)) sampleBounds.set(sample, bounds(sample));
        const shape = sampleBounds.get(sample);
        left = shape.left;
        advance = Math.max(size * .24, (shape.right - shape.left) * size / personalScale + size * (.10 + letterSpacing));
      } else {
        if (options.style === 'personal') missing.add(char);
        if (!fallbackWidths.has(char)) {
          const metrics = measure.measureText(char);
          const rawAdvance = Math.max(metrics.width, metrics.actualBoundingBoxRight || 0);
          fallbackWidths.set(char, Math.max(rawAdvance, size * .16) + size * (letterSpacing * .80));
        }
        advance = fallbackWidths.get(char);
      }
      const scale = 1 + (random() - .5) * .09 * variation;
      return {
        char, sample, left, scale, advance: advance * scale,
        tilt: (wordSlant + (random() - .5) * .065) * variation,
        offset: (wordLift + (random() - .5) * .06) * size * variation
      };
    }

    function placeWord(word) {
      const wordWidth = word.reduce((sum, glyph) => sum + glyph.advance, 0);
      if (line.length && width + gap + wordWidth > maxWidth) newLine();
      if (gap && gap < maxWidth && (line.length || gap + wordWidth <= maxWidth)) width += gap;
      gap = 0;
      for (const glyph of word) {
        if (line.length && width + glyph.advance > maxWidth) newLine();
        line.push({ ...glyph, x: margin + width });
        width += glyph.advance;
      }
    }

    for (const paragraph of draft.normalize('NFC').replace(/\r\n?/g, '\n').split('\n')) {
      let word = [];
      for (const char of graphemes(paragraph)) {
        if (isWhitespace(char) && char !== '\u00a0' && char !== '\u202f') {
          if (word.length) placeWord(word);
          word = [];
          gap += size * (char === '\t' ? wordSpacing * 2.6 : wordSpacing) * (1 + (random() - .5) * .16 * variation);
        } else {
          if (!word.length) {
            wordSlant = (random() - .5) * .055;
            wordLift = (random() - .5) * .055;
          }
          word.push(createGlyph(char));
        }
      }
      if (word.length) placeWord(word);
      newLine();
    }

    return { format, size, margin, firstBaseline, lineHeight, pages, missing, options, draft };
  }

  const samplePaths = new WeakMap();

  function render(canvas, documentLayout, page, pixels) {
    const { format, margin, firstBaseline, lineHeight, size, pages, options } = documentLayout;
    canvas.width = pixels.width;
    canvas.height = pixels.height;
    const ctx = canvas.getContext('2d', { alpha: false });
    const scaleX = canvas.width / format.width;
    const scaleY = canvas.height / format.height;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const ruleOffset = Math.max(3, size * .08);
    let baselineStep = lineHeight;
    if (options.paper === 'ruled' || options.paper === 'grid') {
      const grid = options.paper === 'grid';
      const subdivisions = grid ? Math.max(1, Math.round(lineHeight / 20)) : 1;
      const pitch = Math.max(1, Math.round(lineHeight * scaleY / subdivisions));
      const top = Math.round((firstBaseline + ruleOffset) * scaleY);
      const thickness = Math.max(1, Math.round(.8 * scaleY));
      const end = grid ? canvas.height : Math.floor((format.height - 45) * scaleY);
      baselineStep = pitch * subdivisions / scaleY;
      ctx.fillStyle = grid ? '#dce4ef' : '#cdd8e9';
      for (let y = grid ? top % pitch : top; y < end; y += pitch) {
        ctx.fillRect(0, y, canvas.width, thickness);
      }
      if (grid) {
        const pitchX = Math.max(1, Math.round(pitch * scaleX / scaleY));
        for (let x = Math.round(margin * scaleX) % pitchX; x < canvas.width; x += pitchX) {
          ctx.fillRect(x, 0, Math.max(1, Math.round(.8 * scaleX)), canvas.height);
        }
      }
    }
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    ctx.fillStyle = options.color;
    ctx.font = font(size);
    ctx.textBaseline = 'alphabetic';
    for (const [row, line] of pages[page].entries()) {
      const baseline = firstBaseline + row * baselineStep;
      for (const glyph of line) {
        ctx.save();
        ctx.translate(glyph.x, baseline + glyph.offset);
        ctx.rotate(glyph.tilt);
        ctx.scale(glyph.scale, glyph.scale);
        if (glyph.sample) {
          const factor = size / 148;
          ctx.translate(size * .07, 0);
          ctx.scale(factor, factor);
          ctx.translate(-glyph.left, -pad.baseline);
          if (!samplePaths.has(glyph.sample)) samplePaths.set(glyph.sample, inkShape(glyph.sample));
          ctx.fill(samplePaths.get(glyph.sample));
        } else {
          ctx.fillText(glyph.char, 0, 0);
        }
        ctx.restore();
      }
    }
  }

  function canvasBlob(canvas, type, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('The image could not be encoded.')), type, quality);
    });
  }

  function pngChunks(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const chunks = [];
    for (let offset = 8; offset + 12 <= bytes.length;) {
      const length = view.getUint32(offset);
      const end = offset + length + 12;
      if (end > bytes.length) throw new Error('Invalid PNG image');
      const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
      chunks.push({ type, raw: bytes.subarray(offset, end), data: bytes.subarray(offset + 8, end - 4) });
      offset = end;
      if (type === 'IEND') break;
    }
    return chunks;
  }

  function pngDensityChunk(dpi) {
    const bytes = new Uint8Array(21);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, 9);
    bytes.set([112, 72, 89, 115], 4); // pHYs
    view.setUint32(8, Math.round(dpi / .0254));
    view.setUint32(12, Math.round(dpi / .0254));
    bytes[16] = 1;
    let crc = 0xffffffff;
    for (const byte of bytes.subarray(4, 17)) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    view.setUint32(17, crc ^ 0xffffffff);
    return bytes;
  }

  function printPixels(format) {
    const [width, height] = format.points.map(points => Math.round(points * 300 / 72));
    return { width, height };
  }

  async function png(documentLayout, page) {
    const canvas = document.createElement('canvas');
    render(canvas, documentLayout, page, printPixels(documentLayout.format));
    const image = new Uint8Array(await (await canvasBlob(canvas, 'image/png')).arrayBuffer());
    const parts = [image.subarray(0, 8)];
    for (const chunk of pngChunks(image)) {
      if (chunk.type === 'pHYs') continue;
      parts.push(chunk.raw);
      if (chunk.type === 'IHDR') parts.push(pngDensityChunk(300));
    }
    return new Blob(parts, { type: 'image/png' });
  }

  async function losslessPdfImage(canvas) {
    const bytes = new Uint8Array(await (await canvasBlob(canvas, 'image/png')).arrayBuffer());
    const chunks = pngChunks(bytes);
    const header = chunks[0].data;
    if (header[8] === 8 && header[9] === 2 && header[12] === 0) {
      const data = chunks.filter(chunk => chunk.type === 'IDAT').map(chunk => chunk.data);
      return {
        data,
        filter: ' /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 3 /Columns ' + canvas.width + ' /BitsPerComponent 8 >>'
      };
    }
    const rgba = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const rgb = new Uint8Array(canvas.width * canvas.height * 3);
    for (let source = 0, target = 0; source < rgba.length; source += 4, target += 3) {
      rgb[target] = rgba[source];
      rgb[target + 1] = rgba[source + 1];
      rgb[target + 2] = rgba[source + 2];
    }
    if (typeof CompressionStream === 'function') {
      const compressed = new Blob([rgb]).stream().pipeThrough(new CompressionStream('deflate'));
      return { data: [new Uint8Array(await new Response(compressed).arrayBuffer())], filter: ' /Filter /FlateDecode' };
    }
    return { data: [rgb], filter: '' };
  }

  async function pdf(documentLayout, progress) {
    const { format, pages } = documentLayout;
    const [pageWidth, pageHeight] = format.points;
    const canvas = document.createElement('canvas');
    const encoder = new TextEncoder();
    const chunks = [];
    const offsets = [0];
    let offset = 0;

    function write(value) {
      const bytes = typeof value === 'string' ? encoder.encode(value) : value;
      chunks.push(bytes);
      offset += bytes.byteLength;
    }

    function object(id, value, binary) {
      offsets[id] = offset;
      write(id + ' 0 obj\n' + value);
      if (binary) {
        write('\nstream\n');
        for (const part of binary) write(part);
        write('\nendstream');
      }
      write('\nendobj\n');
    }

    write('%PDF-1.4\n');
    write(new Uint8Array([37, 226, 227, 207, 211, 10]));
    object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    const kids = pages.map((_, index) => (3 + index * 3) + ' 0 R').join(' ');
    object(2, '<< /Type /Pages /Count ' + pages.length + ' /Kids [' + kids + '] >>');
    for (let index = 0; index < pages.length; index++) {
      progress(index + 1, pages.length);
      render(canvas, documentLayout, index, printPixels(format));
      const image = await losslessPdfImage(canvas);
      const pageId = 3 + index * 3;
      const imageId = pageId + 1;
      const commandsId = pageId + 2;
      object(pageId, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pageWidth + ' ' + pageHeight +
        '] /Resources << /XObject << /Ink ' + imageId + ' 0 R >> >> /Contents ' + commandsId + ' 0 R >>');
      object(imageId, '<< /Type /XObject /Subtype /Image /Width ' + canvas.width + ' /Height ' + canvas.height +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8' + image.filter + ' /Length ' +
        image.data.reduce((length, part) => length + part.byteLength, 0) + ' >>', image.data);
      const commands = encoder.encode('q\n' + pageWidth + ' 0 0 ' + pageHeight + ' 0 0 cm\n/Ink Do\nQ');
      object(commandsId, '<< /Length ' + commands.length + ' >>', [commands]);
    }
    const xref = offset;
    write('xref\n0 ' + offsets.length + '\n0000000000 65535 f \n');
    for (const position of offsets.slice(1)) write(String(position).padStart(10, '0') + ' 00000 n \n');
    write('trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return new Blob(chunks, { type: 'application/pdf' });
  }

  return { formats, pad, maxVariants, font, graphemes, isWhitespace, bounds, strokeSample, layout, render, png, pdf };
})();
