const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'docs/photography-manifest.json'), 'utf8'));
const pages = manifest.pages.map(page => typeof page === 'string' ? page : page.path);
const requiredPages = [
  'index.html', 'how-we-help.html', 'methodology.html',
  'ai-strategy-alignment.html', 'workflow-adoption.html',
  'workforce-capability.html', 'organizational-ai-governance.html',
  'adoption-pilot-advisory.html', 'strategy.html'
];

function attributes(tag) {
  const result = {};
  for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
    result[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4];
  }
  return result;
}

function hasClass(attributes, name) {
  return (attributes.class || '').split(/\s+/).includes(name);
}

function localPath(url) {
  assert(!/^(?:[a-z]+:)?\/\//i.test(url), `Image must be locally hosted: ${url}`);
  assert(!url.includes('?') && !url.includes('#'), `Unexpected image URL suffix: ${url}`);
  const relative = url.replace(/^\//, '');
  const absolute = path.resolve(root, relative);
  assert(absolute.startsWith(root + path.sep), `Image escaped repository: ${url}`);
  return { relative: relative.replaceAll('\\', '/'), absolute };
}

const variants = new Map();
for (const asset of manifest.assets) {
  for (const variant of asset.variants) {
    const name = localPath(variant.path).relative;
    assert(!variants.has(name), `Variant path is listed twice: ${name}`);
    variants.set(name, { ...variant, asset });
  }
}

function rasterDimensions(buffer, format) {
  if (format === 'webp') {
    assert.equal(buffer.toString('ascii', 0, 4), 'RIFF');
    assert.equal(buffer.toString('ascii', 8, 12), 'WEBP');
    const kind = buffer.toString('ascii', 12, 16);
    if (kind === 'VP8X') return [buffer.readUIntLE(24, 3) + 1, buffer.readUIntLE(27, 3) + 1];
    if (kind === 'VP8 ') return [buffer.readUInt16LE(26) & 0x3fff, buffer.readUInt16LE(28) & 0x3fff];
    if (kind === 'VP8L') {
      const bits = buffer.readUInt32LE(21);
      return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
    }
    assert.fail(`Unsupported WebP header: ${kind}`);
  }
  assert.equal(buffer.toString('ascii', 4, 8), 'ftyp');
  assert(/avif|avis/.test(buffer.toString('ascii', 8, 40)), 'Expected AVIF file brand');
  const ispe = buffer.indexOf(Buffer.from('ispe'));
  assert(ispe >= 0, 'AVIF image spatial dimensions are missing');
  return [buffer.readUInt32BE(ispe + 8), buffer.readUInt32BE(ispe + 12)];
}

function srcsetCandidates(value) {
  assert(value, 'Responsive srcset is required');
  return value.split(',').map(candidate => {
    const match = candidate.trim().match(/^(\S+)\s+(\d+)w$/);
    assert(match, `Expected a width-descriptor srcset candidate: ${candidate}`);
    const name = localPath(match[1]).relative;
    const variant = variants.get(name);
    assert(variant, `Responsive candidate has no provenance: ${name}`);
    assert.equal(Number(match[2]), variant.width, `Wrong width descriptor: ${name}`);
    return variant;
  });
}

function photoPictures(page) {
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  return [...html.matchAll(/<picture\b[^>]*>([\s\S]*?)<\/picture>/gi)]
    .map(match => {
      const imageTag = match[1].match(/<img\b[^>]*>/i);
      if (!imageTag) return null;
      return {
        image: attributes(imageTag[0]),
        sources: [...match[1].matchAll(/<source\b[^>]*>/gi)].map(source => attributes(source[0]))
      };
    })
    .filter(picture => picture && (hasClass(picture.image, 'card-photo') || hasClass(picture.image, 'photo-hero-image')));
}

test('photography audit covers the homepage, advisory hub, approach and consulting details', () => {
  assert.deepEqual([...pages].sort(), [...requiredPages].sort());
  assert.equal(new Set(manifest.assets.map(asset => asset.id)).size, manifest.assets.length);
});

test('every image documents its source, stock license or supplied-source exception', () => {
  for (const asset of manifest.assets) {
    assert(asset.id && asset.photographer && asset.alt, `Missing asset identity, photographer or description: ${asset.id}`);
    assert(asset.sourceUrl && asset.evidence, `Missing provenance evidence: ${asset.id}`);
    assert(asset.usages.length > 0, `Unused asset: ${asset.id}`);
    for (const usage of asset.usages) {
      assert(pages.includes(usage.page), `Asset usage outside scoped pages: ${asset.id}`);
      assert(usage.slot, `Missing usage slot: ${asset.id}`);
    }
    if (asset.sourcePath) {
      const original = fs.readFileSync(localPath(asset.sourcePath).absolute);
      assert.equal(require('node:crypto').createHash('sha256').update(original).digest('hex'), asset.sourceSha256, 'Retained original changed');
    }
    if (['existing-site', 'user-supplied'].includes(asset.sourceType)) continue;
    const source = new URL(asset.sourceUrl);
    assert(['unsplash.com', 'www.pexels.com', 'pexels.com'].includes(source.hostname), `Unexpected stock source: ${asset.id}`);
    assert(/\/(?:photos|photo)\//.test(source.pathname), `Individual photo page required: ${asset.id}`);
    const license = new URL(asset.licenseUrl);
    assert(['unsplash.com', 'www.pexels.com', 'pexels.com'].includes(license.hostname), `Unexpected license source: ${asset.id}`);
    assert(/license/i.test(license.pathname), `Missing stock license page: ${asset.id}`);
    assert(asset.published && asset.downloadUrl, `Missing publication/download evidence: ${asset.id}`);
  }
});

test('local AVIF and WebP assets match their recorded dimensions and byte sizes', () => {
  for (const [name, variant] of variants) {
    assert(['avif', 'webp'].includes(variant.format), `Unexpected image format: ${name}`);
    assert.equal(path.extname(name), `.${variant.format}`);
    const buffer = fs.readFileSync(localPath(name).absolute);
    assert.equal(buffer.length, variant.bytes, `Byte size differs from manifest: ${name}`);
    assert.deepEqual(rasterDimensions(buffer, variant.format), [variant.width, variant.height], `Intrinsic dimensions differ: ${name}`);
    let [sourceWidth, sourceHeight] = variant.asset.originalDimensions;
    if (variant.asset.cropBox) {
      const [left, top, right, bottom] = variant.asset.cropBox;
      assert(left >= 0 && top >= 0 && right > left && bottom > top && right <= sourceWidth && bottom <= sourceHeight, 'Crop box exceeds original dimensions');
      sourceWidth = right - left;
      sourceHeight = bottom - top;
    }
    assert(variant.width <= sourceWidth && variant.height <= sourceHeight, `Variant upscales its original photograph: ${name}`);
  }
  for (const asset of manifest.assets) {
    for (const format of ['avif', 'webp']) {
      const widths = asset.variants.filter(variant => variant.format === format).map(variant => variant.width);
      assert(new Set(widths).size >= 2, `At least two responsive ${format} sizes required: ${asset.id}`);
    }
  }
});

test('all scoped photographs use local responsive pictures, descriptions and dimensions', () => {
  for (const page of pages) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    const pictures = photoPictures(page);
    const imageCount = [...html.matchAll(/<img\b[^>]*>/gi)].filter(match => {
      const image = attributes(match[0]);
      return hasClass(image, 'card-photo') || hasClass(image, 'photo-hero-image');
    }).length;
    assert.equal(pictures.length, imageCount, `Photograph outside a picture element: ${page}`);
    assert(!/https?:\/\/(?:images\.unsplash\.com|images\.pexels\.com)/i.test(html), `Remote photograph remains in ${page}`);
    for (const { image, sources } of pictures) {
      assert(image.alt && image.alt.trim(), `Missing image description: ${page}`);
      assert.equal(image.decoding, 'async', `Missing asynchronous decoding: ${page}`);
      assert(image.sizes, `Missing sizes attribute: ${page}`);
      const fallback = variants.get(localPath(image.src).relative);
      assert(fallback, `Fallback is missing from provenance manifest: ${page}`);
      assert.equal(fallback.format, 'webp');
      assert.equal(Number(image.width), fallback.width, `Incorrect image width: ${page}`);
      assert.equal(Number(image.height), fallback.height, `Incorrect image height: ${page}`);
      const webp = srcsetCandidates(image.srcset);
      assert(webp.length >= 2 && webp.every(variant => variant.format === 'webp'), `Missing responsive WebP candidates: ${page}`);
      assert(sources.some(source => source.type === 'image/avif'), `Missing AVIF source: ${page}`);
      const sourceVariants = [];
      for (const source of sources) {
        assert(source.sizes, `Missing source sizes: ${page}`);
        assert(['image/avif', 'image/webp'].includes(source.type), `Unexpected picture source format: ${page}`);
        const candidates = srcsetCandidates(source.srcset);
        assert(candidates.length >= 2 && candidates.every(variant => `image/${variant.format}` === source.type), `Source format or responsive candidates are incorrect: ${page}`);
        sourceVariants.push(...candidates);
      }
      assert([...webp, ...sourceVariants].every(variant => variant.asset.id === fallback.asset.id), `Picture combines different photographs: ${page}`);
      assert(fallback.asset.usages.some(usage => usage.page === page), `Missing page usage: ${page}`);
    }
  }
});

test('each hero loads eagerly at high priority and cards load lazily', () => {
  for (const page of pages) {
    const pictures = photoPictures(page);
    const heroes = pictures.filter(picture => hasClass(picture.image, 'photo-hero-image'));
    assert.equal(heroes.length, 1, `Expected one optimized hero: ${page}`);
    assert.equal(heroes[0].image.loading, 'eager', `Hero must not be lazy: ${page}`);
    assert.equal(heroes[0].image.fetchpriority, 'high', `Hero must have high fetch priority: ${page}`);
    for (const { image } of pictures.filter(picture => hasClass(picture.image, 'card-photo'))) {
      assert.equal(image.loading, 'lazy', `Card must load lazily: ${page}`);
      assert.notEqual(image.fetchpriority, 'high', `Card competes with hero priority: ${page}`);
    }
  }
});

test('all fifteen image-bearing homepage and advisory cards have distinct photographs', () => {
  const expected = { 'index.html': 9, 'how-we-help.html': 6 };
  const ids = [];
  for (const [page, count] of Object.entries(expected)) {
    const cards = photoPictures(page).filter(picture => hasClass(picture.image, 'card-photo'));
    assert.equal(cards.length, count, `Card photograph count changed: ${page}`);
    for (const { image } of cards) ids.push(variants.get(localPath(image.src).relative).asset.id);
  }
  assert.equal(new Set(ids).size, 15, 'Card photographs repeat within or between the homepage and advisory hub');
  const hashes = ids.map(id => manifest.assets.find(asset => asset.id === id).sourceSha256);
  assert(hashes.every(hash => /^[a-f0-9]{64}$/.test(hash)), 'Card source hashes are missing');
  assert.equal(new Set(hashes).size, 15, 'Different card IDs reuse the same original image bytes');
});

test('training photographs and shared presentation stay unchanged as the small business links change', () => {
  const original = file => execFileSync('git', ['show', 'origin/main:' + file], { cwd: root, encoding: 'utf8' });
  const current = file => fs.readFileSync(path.join(root, file), 'utf8');
  const media = html => html.match(/<(?:img|source|picture)\b[^>]*>|url\([^)]+\)/gi) || [];
  assert.deepEqual(media(current('training.html')), media(original('training.html')));
  // Only the small business destination and the Labs links may change in the shared menu.
  const otherNavigation = js => js.split('\n').filter(line =>
    !/^\s*\['AI (?:Business Labs|for Small Businesses)','\/ai-(?:workshops-springfield|for-small-businesses)\/'\],$/.test(line) &&
    !(line.trimStart().startsWith('aaContextLinks = [[') && line.includes('/ai-workshops-springfield/#waitlist'))
  );
  assert.deepEqual(otherNavigation(current('navigation.js')), otherNavigation(original('navigation.js')));
  const protectedPaths = [
    // ai-ready-leaders and ai-workshops-springfield are deliberately not
    // listed: the December workshop registration journeys and the Business
    // Labs waiting list are under active, authorised development there.
    'ai-literacy-fluency.html',
    'styles.css', 'adoption.css', 'redesign.css', 'light.css', 'editorial-pages.css',
    'home-services.css', 'navigation.css', 'capability.css'
  ];
  const changed = execFileSync('git', ['diff', '--name-only', 'origin/main', '--', ...protectedPaths], { cwd: root, encoding: 'utf8' }).trim();
  assert.equal(changed, '', `Protected training/workshop files changed:\n${changed}`);
});
