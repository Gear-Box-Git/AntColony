// Every option the settings screen can change, with its starting value. The lead merges these under the saved ones.
export const DEFAULT_SETTINGS = {
  music: .6, effects: .8,          // 0..1
  quality: 'auto',                 // auto | low | medium | high
  uiScale: 1,                      // interface size .85 .. 1.3
  smooth: .5,                      // brush smoothing 0..1
  shake: true, flashes: true,      // screen shake, lightning flashes
  autoPause: true,                 // pause when something goes wrong
  hints: true,                     // first-time cards and calm tips
};
