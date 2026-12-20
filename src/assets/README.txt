Put game assets here. Every file must have an entry in credits.json or the build fails.

  audio/<name>.ogg|mp3|wav|m4a  -> registered as sound "<name>"   (e.g. audio/ui.click.ogg -> "ui.click")
  audio/music/<name>.*          -> registered as music track "<name>"
  img/**                        -> game.assets.image("img/hero.png")
  fonts/**                      -> load with loadFont() in ui.ts (licence must be OFL/Apache/CC0/own)

Optional UI sounds the kit plays if present: ui.click, ui.move, ui.back.
Human-made CC0 packs: https://kenney.nl/assets (CC0, attribution not required: https://kenney.nl/support).
