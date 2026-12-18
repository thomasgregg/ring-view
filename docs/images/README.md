# README image assets

`ring-view-icon.svg` is the editable source for the Ring View project icon.
`ring-view-icon.png` and `ring-view-icon@2x.png` are transparent 256 px and
512 px exports for repository and web use. The palette is blue `#1C90CB`,
charcoal `#3F3F3F`, and white.

## Recordings screenshots

[The Recordings section](../../README.md#recordings) shows the clip list and the same dialog during playback. Both captures show the Ring View 0.18 interface with Home Assistant dialog components, sample Reolink timestamps and the Gate scene from the [overview](ring-view-overlay.webp). The list includes clips with and without thumbnails. No private camera footage appears in either screenshot.

| File | Dimensions | Layout |
| --- | --- | --- |
| [recordings.jpg](recordings.jpg) | 1128 × 500 | List and player side by side |
| [recordings-mobile.jpg](recordings-mobile.jpg) | 624 × 976 | The same views stacked for narrow README pages |

## Current illustrations

The overview shows the Ring View 0.18 controls. The layout and editor
illustrations show Ring View 0.17.0. The mockups use sample scenes and contain no private
camera footage. The editor examples show one possible
configuration. Fields and actions depend on the selected entities.

| File | Purpose |
| --- | --- |
| [Gate overview](ring-view-overlay.webp) · [Narrow](ring-view-overlay-mobile.webp) | Camera card in overlay mode |
| [Feature icons](features/) | The [feature table](../../README.md#features-at-a-glance) uses small [Material Design Icons](https://pictogrammers.com/library/mdi/) and a Live indicator. The labels and links are Markdown. |
| [dashboard-layouts.webp](dashboard-layouts.webp) | Overlay, Top toolbar and Bottom toolbar with equal outer dimensions and the same gate scene |
| [ring-view-controls.webp](ring-view-controls.webp) | Annotated Live dashboard with labels outside the picture |
| [editor-overview.webp](editor-overview.webp) | Camera selection, configuration sections and preview actions |
| [editor-card-behavior.webp](editor-card-behavior.webp) | Bottom toolbar selection and the resulting preview |

The README pins the 0.17 illustrations to the artwork commit so they also
work outside GitHub. When replacing an image, update its link
and source together. The configuration guide uses a relative path.

## Earlier images

The [original collage](ring-view-overview.webp) shows three different cameras. The current layout comparison uses one camera throughout.

The previous README used `ring-view-modes-rounded.png`. It combines a Home
Assistant camera capture from 14 September 2026 with six labels, curved
arrows and rounded framing. The earlier sources are `ring-view-modes.png`
and `ring-view-annotations.png`.

The original `configuration-editor.png` and `configuration-editor-wide.png`
show the Home Assistant editor on 12 September 2026. Each is a single
capture with transparent corners. The wide version shows Card behavior
expanded. These images document the older editor.
