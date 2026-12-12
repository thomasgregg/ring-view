# Rollback

[← Ring View](../README.md)

Before updating, save your dashboard YAML and create a [Home Assistant backup](https://www.home-assistant.io/common-tasks/general/backups/).
If you see the old interface after an update, refresh the dashboard and any
other open clients first.

## Marketplace or HACS installation

For a **Marketplace** update, Home Assistant [recommends restoring a backup](https://www.home-assistant.io/integrations/marketplace/#installing-another-version).
**Install another version** is for choosing a version at installation time.
Before restoring, review the scope of the backup and save any changes made
since it was taken. Restoring Home Assistant can affect more than this card.

If you still use **HACS**, open Ring View and choose **Redownload** from the
menu if available. Select the previously working release. For example, the
stable version before v0.15.0 was [v0.14.2](https://github.com/thomasgregg/ring-view/releases/tag/v0.14.2).

## Manual installation

1. Download `ring-view.js` from the [previously working release](https://github.com/thomasgregg/ring-view/releases).
2. Replace the bundle at `<config>/www/ring-view.js`. Keep the existing dashboard resource and refresh the browser. If the browser still loads the old file, change the resource’s version query, for example to `/local/ring-view.js?v=0.14.2`.

## Check the dashboard

Restore the card settings that match your installed version. For example,
v0.14.2 predates picture-in-picture, so remove `show_pip_button` if you added
it. Reload each browser or Companion app, then check recording playback,
Live startup and closing the viewer.

Replacing the JavaScript alone leaves your notification automation, saved
snapshots and optional backend patch in place. Manage those separately.

## Return to native cards

Replace Ring View with Home Assistant camera cards on each dashboard.
Remove the JavaScript resource only after no dashboard references
`custom:ring-view`. Check [notification links](notifications.md#setup) too.
They need a matching Ring View card to open the viewer.
