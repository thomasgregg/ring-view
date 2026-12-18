# Ring View development

## Use Home Assistant defaults first

Always start with the native Home Assistant component and its default behavior. Check the equivalent screen in the supported HA frontend before changing UI. Reuse its icons, wording, layout, spacing, typography, colors, focus handling, keyboard navigation and loading indicators wherever possible. Keep the native accessible label and avoid adding redundant visible text.

Use the same shared components across the dashboard, expanded viewer, Recordings and editor preview. Use HA theme tokens for any necessary layout adjustments. Keep custom CSS and fallback controls limited to gaps in HA support. Document the reason for exceptions and test both native and fallback paths.

For Recordings, keep the dialog stable while content loads. Center the default HA spinner in the available content area. Test navigation, loading, errors, focus and narrow screens, including the return from a selected clip.
