# Test photos

Other test photos are made by the tests. Only HEIC is kept here, because Magick.NET cannot write it
([SPEC-005 plan](../../../docs/specs/005-photo-upload/plan.md) DEC-508).

| File | What it is |
|---|---|
| `portrait.heic` | Generated on 2026-12-15, not a photo of anything: red, green, blue and white quarters. 3024 × 4032 px upright, stored sideways with a rotation, in 48 tiles of 512 px, as phones do. No location, camera or personal data. |

Never add a real family photo (NFR-505). A real iPhone photo is checked with `check-photo` outside the repository.

How it was made, in a container of `debian:trixie-slim` with `libheif-examples` (`heif-enc` 1.23.7), `libheif-plugin-x265`,
`imagemagick` and `libimage-exiftool-perl`:

```bash
convert -size 1512x2016 xc:red xc:green +append top.png
convert -size 1512x2016 xc:blue xc:white +append bottom.png
convert top.png bottom.png -append -rotate -90 -quality 92 sideways.jpg
exiftool -overwrite_original -n -Orientation=6 sideways.jpg
heif-enc -q 60 --cut-tiles 512 sideways.jpg -o portrait.heic
```
