# Advisory photography audit and implementation

Source and license review: December 3, 2026.

The homepage and advisory hub previously used the same two remote Unsplash images across all 15 photographic cards. Six capability pages repeated those images as CSS hero backgrounds. The homepage, advisory hub and approach page also shared `img/advisory-team.webp`, whose original source was not documented. Absence of provenance is not proof that an image is AI-generated.

## Scope and exclusions

Updated `index.html`, `how-we-help.html`, `methodology.html`, `ai-strategy-alignment.html`, `workflow-adoption.html`, `workforce-capability.html`, `organizational-ai-governance.html` and `adoption-pilot-advisory.html`.

Training and workshop pages are excluded: `training.html`, `ai-literacy-fluency.html` (workshops and team learning), `ai-ready-leaders/**`, and `ai-workshops-springfield/**`. Their page files, shared presentation styles, scripts and original photo assets are unchanged. The homepage and advisory hub still link to literacy/training; their illustrative cards are within this audit.

`strategy.html` already uses an actual Arrell exhibition photograph, so its page remains unchanged. `responsible-ai-transformation-design.html` has no photographic slots. Existing meaningful capability SVGs and the methodology diagram are preserved.

## Selection and provenance

The user supplied a visual reference showing mature, diverse executives around a warm wooden boardroom table. The final selection adds ten Pexels photographs of established professionals, senior women leading discussions, intergenerational teams, document reviews and suited executive conversations. Eleven Unsplash photographs provide additional diverse professional scenes, workflow planning, analysis and architecture. Each of the 15 cards and eight replaced heroes has a different original photograph.

The 21 newly introduced stock photographs have individual source-page and license records in [photography-manifest.json](photography-manifest.json). Each record includes photographer, publication date, capture date/camera when displayed, evidence, download URL, download SHA-256, crop focal point, page/slot usage, and every derivative's format, actual dimensions and byte size. Individual sources displayed a free license. [Unsplash License](https://unsplash.com/license) and [Pexels License](https://www.pexels.com/license/) permit free website use and ordinary modification. These are regular free photographs, not Unsplash+ or generated images.

Evidence of real photography includes publication in 2016–2021 and camera/capture metadata where available. The [WOCinTech project](https://www.wocintechchat.com/blog) also documents real professional participants and its original 2015–2016 photo shoots. Images were visually reviewed before selection. This is a documented provenance review, not forensic authentication; a photographed conference discussion does not establish that an actual governing board is depicted.

The existing principal portrait and exhibition photograph are used for the homepage About and Our Work cards, respectively, with their existing first-party context. Their original photographer/rights records were not supplied by the repository; the manifest identifies that limitation and asserts no new free-stock license for them. Stock subjects are not identified as Arrell staff, clients, directors or endorsers. A visible disclosure and [public photo credits](../photo-credits.html) accompany the updated pages; WOCinTech receives project attribution.

## Delivery and performance

- All 23 photographs are hosted locally in `img/photography/`, with 170 AVIF/WebP variants totaling 7,318,094 bytes. Browsers download selected variants, not the entire collection.
- Cards use 480/800/1200-pixel variants (the existing 1024-pixel portrait is never enlarged). Heroes use 960/1440/1920-pixel landscape variants and separate 480/800-pixel mobile crops.
- `<picture>`, `srcset`, `sizes`, intrinsic width/height, asynchronous decoding and meaningful alt text are present. Above-fold heroes load eagerly at high priority; cards load lazily.
- The homepage 1440-pixel hero is 43,145 bytes in AVIF (61,974 in WebP). The largest 800-pixel AVIF card is 40,658 bytes. These are asset byte sizes, not a measured Lighthouse or real-user performance claim.
- Navy/gold branding and existing content are retained. Cards show the photograph above a solid navy text panel so faces remain visible and copy is readable. Mobile heroes show a photographic band above their copy. Styles apply only to `.verified-photography` pages in the existing opt-in stylesheet.
- No original repository photo assets were deleted. In particular `advisory-team.webp` remains required by excluded/out-of-scope pages and shared CSS. Only 78 unused intermediate derivatives created during this task were removed after verifying the directory did not exist on the baseline branch.

To reproduce the derivatives, install/use Pillow with WebP and AVIF support, download the documented stock URLs into a separate originals directory as `<asset-id>.jpg`, then run:

```text
python scripts/optimize-photography.py --originals-dir /path/to/originals
```

The script reads existing first-party sources directly, checks input hashes before replacement, normalizes orientation, crops/resizes and re-encodes. It performs no network requests or generative editing. Full-resolution source files and unused candidates are not included in the repository.

## Validation

- `node --test tests/photography.test.cjs`: **7 passed, 0 failed**. Checks cover scope, source/license/evidence, real file signatures/dimensions/bytes, no upscaling, all responsive sources, local hosting, descriptions and dimensions, loading priority, 15 distinct card source hashes, and unchanged protected training/workshop files.
- `node --test tests/*.test.cjs`: **10 passed, 5 failed**. The same five failures existed on the untouched checkout: four business-labs waitlist cases (stale copy expectations and an incomplete `querySelectorAll` mock), plus the intake reset assertion. Existing assessment, newsletter and JavaScript syntax checks pass; 38 JavaScript files/inline scripts parse.
- Browser checks on all eight updated pages at **320, 390, 768 and 1440 CSS pixels** found no horizontal overflow and confirmed loaded hero images. Visual inspection covered desktop/mobile homepage and advisory cards, retained About/Our Work imagery, architecture and consulting hero crops, copy contrast and the public credits page. The credits page has 23 entries and no mobile overflow. Mobile crop placement was adjusted after inspection. No console errors were observed in the local preview session.
- `git diff --check` passes.
- This repository is static HTML/CSS/JavaScript and has no package manifest or build command. No framework build or Lighthouse score is claimed.

Changes are prepared on a feature branch for pull-request review. Main was not changed, and no deployment was performed or verified.
