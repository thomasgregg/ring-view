# Rollback

The card does not modify entities or Home Assistant backend state, so rollback affects only the frontend resource and dashboard YAML.

## Marketplace or HACS installation

1. Open **Settings → Marketplace → Installed → Ring View**. From the menu, choose **Install another version**. In older HACS installations, open Ring View under **Frontend** and choose **Redownload**.
2. Select the previously working release and confirm. To return to the stable version immediately preceding the 0.15.0 betas, select **v0.14.2**.
3. Reload the dashboard when prompted. If another browser or Companion app still displays the old card, refresh that client too.

## Manual installation

1. Replace `<config>/www/ring-view.js` with the bundle from the previously working release.
2. Keep the same resource URL and refresh with cache bypass. If necessary, append a temporary version query such as `?v=0.1.0` to the resource URL.

## Return to native cards

If no custom-card version is suitable, remove the test card from the dashboard and restore the pre-existing Home Assistant `picture-entity` recording card and live tile. Remove the JavaScript resource only after no dashboard references `custom:ring-view`.

During initial rollout, do not replace the existing native cards until recording playback, live startup, and live-session teardown have been verified on the target Home Assistant installation.
