# Advisory photography audit and implementation

Source and license review: December 3, 2026.

The homepage and advisory hub previously used the same two remote Unsplash images across all 15 photographic cards. Six capability pages repeated those images as CSS hero backgrounds. The homepage, advisory hub and approach page also shared `img/advisory-team.webp`, whose original source was not documented. Absence of provenance is not proof that an image is AI-generated.

## Scope and exclusions

Updated `index.html`, `how-we-help.html`, `methodology.html`, `ai-strategy-alignment.html`, `workflow-adoption.html`, `workforce-capability.html`, `organizational-ai-governance.html` and `adoption-pilot-advisory.html`.

Training and workshop pages are excluded: `training.html`, `ai-literacy-fluency.html` (workshops and team learning), `ai-ready-leaders/**`, and `ai-workshops-springfield/**`. Their page files, shared presentation styles, scripts and original photo assets are unchanged. The homepage and advisory hub still link to literacy/training; their illustrative cards are within this audit.

The initial audit retained the actual Arrell exhibition photograph on `strategy.html`. A later owner-requested update replaces it with the verified executive conference-room photograph; see the strategy-page update below. `responsible-ai-transformation-design.html` has no photographic slots. Existing meaningful capability SVGs and the methodology diagram are preserved.

## Selection and provenance

The user supplied a visual reference showing mature, diverse executives around a warm wooden boardroom table. After the three user-selected card replacements, the current selection includes eight Pexels photographs and eleven distinct Unsplash photographs of professional scenes, workflow planning, analysis and architecture. One existing principal portrait and two further user-supplied images complete the collection. The manifest contains 23 asset inputs representing 22 underlying images: the user-selected Adoption & Pilot Advisory input is another crop of the verified Unsplash photograph already used in the How We Help hero. All 15 photographic cards still use distinct underlying images.

The original audit introduced 21 stock photographs. Nineteen distinct verified stock photographs remain after the user-selected replacements, represented by 20 asset records because the pilot card reuses the How We Help hero's source photograph. Individual source-page and license records are in [photography-manifest.json](photography-manifest.json). Each record includes photographer, publication date, capture date/camera when displayed, evidence, download URL, input SHA-256, crop focal point or explicit crop box, page/slot usage, and every derivative's format, actual dimensions and byte size. Individual stock sources displayed a free license. [Unsplash License](https://unsplash.com/license) and [Pexels License](https://www.pexels.com/license/) permit free website use and ordinary modification. These verified stock sources are regular free photographs, not Unsplash+ or generated images.

Evidence of real photography includes publication in 2016–2021 and camera/capture metadata where available. The [WOCinTech project](https://www.wocintechchat.com/blog) also documents real professional participants and its original 2015–2016 photo shoots. Images were visually reviewed before selection. This is a documented provenance review, not forensic authentication; a photographed conference discussion does not establish that an actual governing board is depicted.

The existing principal portrait is used for the homepage About card. The Our Work and homepage Organizational AI Governance cards use the exact images supplied by the user on December 3, 2026. Their original PNGs are retained unchanged at `img/our-work-session.png` and `img/governance-discussion.png`. Photographer/rights records were not supplied for these three non-stock assets; the manifest identifies that limitation and asserts no free-stock license for them. The user explicitly authorized each supplied image for its card. The supplied images' authenticity and upstream provenance were not independently established. Stock subjects are not identified as Arrell staff, clients, directors or endorsers. A visible disclosure and [public photo credits](../photo-credits.html) accompany the updated pages; WOCinTech receives project attribution.

## Delivery and performance

- All 23 asset inputs have locally hosted derivatives in `img/photography/`, with 170 AVIF/WebP variants totaling 7,347,114 bytes. Browsers download selected variants, not the entire collection. The three retained input PNGs total a separate 8,619,481 bytes and are not requested by the homepage cards.
- Cards use 480/800/1200-pixel variants (the existing 1024-pixel portrait is never enlarged). Heroes use 960/1440/1920-pixel landscape variants and separate 480/800-pixel mobile crops.
- `<picture>`, `srcset`, `sizes`, intrinsic width/height, asynchronous decoding and meaningful alt text are present. Above-fold heroes load eagerly at high priority; cards load lazily.
- The homepage 1440-pixel hero is 43,145 bytes in AVIF (61,974 in WebP). The largest current 800-pixel AVIF card is 39,160 bytes. These are asset byte sizes, not a measured Lighthouse or real-user performance claim.
- Navy/gold branding is retained. Cards show the photograph above a solid navy text panel so faces remain visible and copy is readable. Mobile heroes show a photographic band above their copy. Styles apply only to `.verified-photography` pages in the existing opt-in stylesheet. The subsequent user-requested content removals are listed below.
- No original repository photo assets were deleted. In particular `advisory-team.webp` remains required by excluded/out-of-scope pages and shared CSS. The original audit removed 78 unused intermediate derivatives after verifying the directory did not exist on its baseline branch. The three card replacements remove only their 18 superseded, unreferenced derivatives. Original repository photo assets remain unchanged.

To reproduce the derivatives, install/use Pillow with WebP and AVIF support, download the documented stock URLs into a separate originals directory as `<asset-id>.jpg`, then run:

```text
python scripts/optimize-photography.py --originals-dir /path/to/originals
```

The script prefers a retained `sourcePath` when provided, otherwise reading the downloaded stock input. It checks input hashes before replacement, normalizes orientation, applies any explicit `cropBox`, crops/resizes and re-encodes. It performs no network requests or generative editing. The three user-provided Our Work, Governance and Adoption & Pilot Advisory PNG inputs are retained for reproducibility; other downloaded stock originals and unused candidates are not included in the repository.

## Validation

- `node --test tests/photography.test.cjs`: **7 passed, 0 failed**. Checks cover scope, source/license/evidence, real file signatures/dimensions/bytes, no upscaling, all responsive sources, local hosting, descriptions and dimensions, loading priority, 15 distinct card source hashes, and unchanged protected training/workshop files.
- During the original audit, `node --test tests/*.test.cjs`: **10 passed, 5 failed**. The same five failures existed on the untouched checkout: four business-labs waitlist cases (stale copy expectations and an incomplete `querySelectorAll` mock), plus the intake reset assertion. Existing assessment, newsletter and JavaScript syntax checks passed; 38 JavaScript files/inline scripts parsed. The unchanged full suite was not rerun for the subsequent card/layout changes.
- Original audit browser checks on all eight updated pages at **320, 390, 768 and 1440 CSS pixels** found no horizontal overflow and confirmed loaded hero images. Visual inspection covered desktop/mobile homepage and advisory cards, the then-current About/Our Work imagery, architecture and consulting hero crops, copy contrast and the public credits page. The credits page had 23 entries and no mobile overflow. Mobile crop placement was adjusted after inspection. No console errors were observed in that local preview session. Validation of subsequent changes is recorded with their respective pull requests.
- `git diff --check` passes.
- This repository is static HTML/CSS/JavaScript and has no package manifest or build command. No framework build or Lighthouse score is claimed.

The original audit was merged in pull request #65. The Our Work/Governance photo replacements and homepage/navigation follow-up were merged in pull request #66. The current advisory-introduction and pilot-card changes are prepared for pull request #67. Deployment of those current changes is not verified here.

## Our Work card update — December 3, 2026

Replaced only the homepage Our Work card photograph with the exact user attachment. Retained the presenter and group in the 3:2 crop, meaningful scene alt text, responsive 480/800/1200-pixel AVIF and WebP variants, intrinsic dimensions, lazy loading and asynchronous decoding. Removed only the six now-unreferenced exhibition-card derivatives; the exhibition original and its use on `strategy.html` remain unchanged. Training/workshop pages and their assets are untouched. The original stock-photo audit and its baseline failures above remain historical context; verification for this narrow replacement is recorded in its pull request.

## Organizational AI Governance card update — December 3, 2026

Replaced the homepage Organizational AI Governance card with the second exact user attachment, retaining the foreground speaker and surrounding discussion in a 3:2 crop. Added 480/800/1200-pixel AVIF/WebP versions, scene-based alt text and the unchanged input PNG at `img/governance-discussion.png`. The source is recorded as user-supplied, not independently verified free stock: the photographer, original license, authenticity and identity of the meeting were not independently established. No image generation, generative editing or identity claim is used. Only the six superseded, unreferenced card derivatives were removed. The advisory hub Governance photograph and consulting detail page retain their existing imagery; the hub's separate situation section is removed as requested below. Training/workshop pages remain unchanged.

## Homepage and advisory navigation follow-up — December 3, 2026 (PR #66)

The follow-up combines the two homepage photo swaps above with full-width heading/description introductions for the homepage advisory and readiness sections. It removes the homepage “Explore advisory services” CTA, readiness note and “Explore our approach” link. On How We Help, it removes the entire “Where are you now? / Find the capability that matches your situation.” section, including all six situation cards. The six photographic advisory-service cards and the other How We Help content are retained. Training/workshop pages and assets remain excluded.

## Advisory introduction and pilot-card follow-up — December 3, 2026 (PR #67)

Removed the How We Help “Start with clarity / Where to begin.” section and its three introductory columns. Its hero heading and supporting sentence use the full content width, with fluid heading type and natural wrapping on smaller screens. The six photographic advisory-service cards remain unchanged.

Replaced only the homepage Adoption & Pilot Advisory card image with the exact user-supplied PNG retained at `img/adoption-pilot-team.png`. Visual and pixel comparison identifies it as a 16:9 crop of the previously verified Christina / WOCinTech Unsplash photograph `ftCWdZOFZqo`, already used in the How We Help hero; the manifest records that shared underlying identity and comparison evidence. The known source, photographer and Unsplash license attribution are retained. An explicit source crop `(300, 240, 1560, 1080)` preserves the participants while reducing ceiling space, producing 480/800/1200-pixel AVIF/WebP variants without enlargement. Only the six superseded `formal-document-advisory` card derivatives were removed. All 15 card photographs remain distinct from one another; the pilot photograph also appears in the advisory hero. Training/workshop pages and assets remain untouched.

## Strategy conversation page update

Replaced only the `strategy.html` exhibition hero with the existing Kampus Production conference-room photograph, Pexels photo 8463151, published June 24, 2021, under the Pexels License. Its individual source, license, 2021 publication evidence and source hash remain recorded under `executive-conference-room` in the manifest. This is illustrative stock; neither the alternative text nor page copy identifies the subjects as Arrell staff, clients or actual board members. No new image generation, editing, download or derivative asset is introduced.

The hero reuses the locally hosted 960/1440/1920-pixel AVIF/WebP landscape versions with responsive selection, explicit dimensions, descriptive alternative text, eager loading and high fetch priority. On phones and small tablets the full landscape photograph appears above the text, preserving the meeting participants instead of reusing the narrow portrait crop. The original exhibition asset is retained because it may still be used elsewhere.

The discussion heading now uses the section width and aligns with the three numbered discussion points. The layout has consistent top rules, spacing and type; the call note is shortened to its positive statement about fit and next steps. The booking form and its behavior are unchanged. New styling is in `strategy.css`, loaded only by this page. Training/workshop pages and their shared presentation are unchanged.

Validation: eight photography/JavaScript checks passed. Local Edge checks at 360, 390, 768, 1024, 1440 and 1920 pixels verified responsive image loading, no horizontal overflow or missing local resources, a one-line discussion heading at desktop widths, full landscape composition above the copy below 900 pixels, and three-column/one-column discussion layouts. Desktop and phone screenshots were visually inspected; mobile navigation opened/closed and the booking form matched the original markup exactly. No live inquiry was submitted. This static site has no build command.
