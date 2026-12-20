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
menu if available. Select the previously working release.

## Manual installation

1. Download `ring-view.js` from the [previously working release](https://github.com/thomasgregg/ring-view/releases).
2. Replace the bundle at `<config>/www/ring-view.js`. Keep the existing dashboard resource and refresh the browser. If the browser still loads the old file, change the resource’s version query, for example to `/local/ring-view.js?v=0.15.0`.

## Check the dashboard

Restore the dashboard YAML saved before the upgrade. [v0.15.0](https://github.com/thomasgregg/ring-view/releases/tag/v0.15.0) requires both `live_entity` and `recording_entity` explicitly. A card created with 0.17.0 with one `entity`, detected roles or disabled sources cannot simply be copied back. Check the [explicit pair example](entities.md#existing-cards-with-an-explicit-pair). If the camera only supplies one role, use a native camera card until you can use the newer version again.

Refresh every client. Check the loaded [bundle version](configuration.md#manual-installation), both video modes, closing the viewer and the camera assignments before restoring door access. For releases before v0.15.0, also remove `show_pip_button`.

Replacing the JavaScript alone leaves your notification automation, saved
snapshots and installed integrations in place. A card rollback does not require reinstalling the [retired backend patch](backend-patch.md). If you also upgraded the notification blueprint, restore its previous version and saved automation inputs before using it with 0.15.0.

## Return to native cards

Replace Ring View with Home Assistant camera cards on each dashboard.
Remove the JavaScript resource only after no dashboard references
`custom:ring-view`. Check [notification links](notifications.md#setup) too.
They need a matching Ring View card to open the viewer.
