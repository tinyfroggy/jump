// Options pages for the menu (M4): Settings (Video, Audio, Gameplay, Controls, Accessibility),
// Credits and the Training Room's Developer tools. Each page is a list of rows:
//   { label, value?, adjust?(dir), run?(), page?, action?, confirm?, help?, dim?, header? }
// Values are read live; changes apply immediately and are saved (settings) or are session-only
// (developer tools). Only options that really do something are listed.
import { SETTINGS, SCHEMA, stepSetting, setSetting, resetSettings, resetControls } from '../core/settings.js';
import { REMAPPABLE, ACTION_LABELS, bindingOf, codeName } from '../core/input.js';
import { worksOwnsAudio, worksAudioRows } from '../works/audio/settings.js';

const ON = v => (v ? 'ON' : 'OFF');
const UP = v => String(v).toUpperCase();
const bar = v => `${'■'.repeat(v)}${'□'.repeat(10 - v)} ${String(v * 10).padStart(3)}%`;

function setting(key, label, help, fmt) {
  const d = SCHEMA[key];
  const show = fmt || (d.type === 'bool' ? ON : d.type === 'level' ? bar : UP);
  const row = { label, value: show(SETTINGS[key]), adjust: dir => stepSetting(key, dir), help };
  // set: null when nothing changed (no save attempted), else setSetting's saved/not-saved (B5-2).
  if (d.type === 'level') row.set = v => SETTINGS[key] !== v ? setSetting(key, v) : null;
  return row;
}

// Key and button names per remappable action, padded to shared column widths (the menu font is
// monospace, so the keyboard and controller columns line up under their headers).
function controlRows() {
  const rows = REMAPPABLE.map(a => {
    const b = bindingOf(a);
    return {
      a,
      keys: [...b.keys.filter(Boolean).map(codeName), ...b.mouse.map(codeName)].join(' / ') || '—',
      pad: b.pad.filter(Boolean).map(codeName).join(' / ') || '—',
    };
  });
  const kw = Math.max('KEYBOARD'.length, ...rows.map(r => r.keys.length));
  const pw = Math.max('CONTROLLER'.length, ...rows.map(r => r.pad.length));
  return rows.map(r => ({ ...r, kw, pw }));
}

const GROUPS = {
  video: ['scaling', 'autoFullscreen', 'parallax', 'detail', 'vignette', 'fpsCounter'],
  audio: ['master', 'music', 'sfx', 'ambient', 'mute'],
  access: ['reduceMotion', 'reduceFlashes', 'shake', 'particles', 'highContrast', 'largeText'],
};

function restore(label, keys, extra) {
  return { label, confirm: `${label}? This cannot be undone.`, run: () => { const ok = resetSettings(keys); if (extra) extra(); return ok; }, help: 'Puts every option on this page back to its default.' };
}

// Stick deadzone as a bar: click or drag sets it anywhere in 5%..60%, hold left / right to nudge.
const DZ_MIN = 0.05, DZ_MAX = 0.6;
function deadzoneRow(actions) {
  const dz = actions.deadzone(), cells = Math.round((dz - DZ_MIN) / (DZ_MAX - DZ_MIN) * 10);
  return {
    label: 'Stick deadzone', value: `${'■'.repeat(cells)}${'□'.repeat(10 - cells)} ${String(Math.round(dz * 100)).padStart(3)}%`,
    adjust: (dir, n = 1) => actions.setDeadzone(dir * n),
    setFrac: f => { const cur = actions.deadzone(), want = Math.round((DZ_MIN + f * (DZ_MAX - DZ_MIN)) * 100) / 100; if (want === cur) return false; actions.setDeadzone(Math.round((want - cur) * 100)); return true; },
    help: 'Right-stick aim deadzone. Click or drag the bar, or hold left / right. Raise it if aim drifts when you let go.',
  };
}

const PAGES = {
  settings: ({ actions }) => ({
    title: 'SETTINGS',
    rows: [
      { label: 'Video', page: 'video', help: 'Fullscreen, background detail, parallax, vignette, frame counter.' },
      { label: 'Audio', page: 'audio', help: 'Master, music, effects and ambience volume.' },
      { label: 'Gameplay', page: 'gameplay', help: 'Weapon switching and weapon order.' },
      { label: 'Controls', page: 'controls', help: 'Rebind keys and controller buttons, stick deadzone.' },
      { label: 'Accessibility', page: 'access', help: 'Reduce motion and flashes, screen shake, particles, contrast, text size.' },
      { ...restore('Restore all defaults', Object.keys(SCHEMA), () => { resetControls(); actions.resetGameplay(); }), help: 'Every setting, control binding and gameplay option goes back to its default. Your save and records are kept.' },
    ],
  }),
  video: ({ actions }) => ({
    title: 'SETTINGS · VIDEO',
    rows: [
      { label: 'Fullscreen', value: ON(actions.isFullscreen()), run: () => actions.fullscreen(), adjust: () => actions.fullscreen(), help: 'Fill the whole screen (hold Esc, or choose this again, to leave). F11 also works.' },
      setting('autoFullscreen', 'Start in fullscreen', 'Goes fullscreen on your first click or key press (browsers do not allow it from a controller button or before you touch the page).'),
      setting('scaling', 'Picture size', 'FILL: the game fills the window with sharp scaling. PIXEL: whole pixels only, so there may be black borders.'),
      setting('parallax', 'Background parallax', 'How far background layers move against the play space. OFF keeps them still.'),
      setting('detail', 'Background detail', 'LOW removes animated machinery, ambience and some decoration (faster on weak machines).'),
      setting('vignette', 'Vignette', 'Darkens the screen corners slightly (never over characters).'),
      setting('fpsCounter', 'Frame counter', 'Shows frames per second in the corner.'),
      restore('Restore video defaults', GROUPS.video),
    ],
  }),
  // The Unending Works (its runs and its title) has its own mix and levels (saved separately);
  // everywhere else the original audio settings below apply.
  audio: () => (worksOwnsAudio() ? { title: 'SETTINGS · AUDIO', rows: worksAudioRows() } : {
    title: 'SETTINGS · AUDIO',
    rows: [
      setting('master', 'Master volume', 'All sound. Left / right to change.'),
      setting('music', 'Music', 'The generated title theme and zone motifs.'),
      setting('sfx', 'Sound effects', 'Weapons, movement, enemies and menus.'),
      setting('ambient', 'Ambience', 'Machinery, wind and fire in each zone.'),
      setting('mute', 'Mute all', 'Silences everything without changing the levels.'),
      restore('Restore audio defaults', GROUPS.audio),
    ],
  }),
  gameplay: ({ world, actions }) => ({
    title: 'SETTINGS · GAMEPLAY',
    rows: [
      { label: 'Weapon switching', value: actions.switchLabel(), action: 'switching', help: 'MANUAL, ASSISTED or SEQUENCE. Opens the selector.' },
      { label: 'Weapon order', value: '›', action: 'loadout', help: 'The order of your weapons (slot number = weapon key). Saved.' },
      { label: 'Restore gameplay defaults', confirm: 'Restore gameplay defaults? Weapon switching goes back to ASSISTED.', run: () => actions.resetGameplay(), help: 'Weapon switching back to ASSISTED.' },
    ],
  }),
  controls: ({ actions, menu }) => ({
    title: 'SETTINGS · CONTROLS',
    wide: 300,
    rows: [
      (({ kw, pw }) => ({ label: 'Action', value: `${'KEYBOARD'.padStart(kw)}   |   ${'CONTROLLER'.padEnd(pw)}`, header: true }))(controlRows()[0]),
      ...controlRows().map(({ a, keys, pad, kw, pw }) => {
        return {
          label: ACTION_LABELS[a], value: `${keys.padStart(kw)}   |   ${pad.padEnd(pw)}`,
          run: () => Object.assign(menu, { screen: 'rebind', rebind: { action: a, label: ACTION_LABELS[a], t: 0 } }),
          help: 'Enter / A, then press a key or button to replace the first binding. Used bindings swap.',
        };
      }),
      deadzoneRow(actions),
      { label: 'Restore control defaults', confirm: 'Restore all key and button bindings and the stick deadzone?', run: () => { const ok = resetControls(); actions.resetStick(); return ok; }, help: 'Default keys, buttons and stick settings.' },
    ],
  }),
  access: () => ({
    title: 'SETTINGS · ACCESSIBILITY',
    rows: [
      setting('reduceMotion', 'Reduce motion', 'Calmer backgrounds: reduced parallax, slower ambience, no spinning machinery.'),
      setting('reduceFlashes', 'Reduce flashes', 'Softer hazard flash, steady (non-flickering) lights.'),
      setting('shake', 'Screen shake', 'Strength of screen shake. 0 turns it off.'),
      setting('particles', 'Particles', 'Sparks, dust and debris. Gameplay effects stay visible.'),
      setting('highContrast', 'High contrast', 'Darker backgrounds behind the play space and solid menu panels.'),
      setting('largeText', 'Large text', 'Larger menu and HUD text.'),
      restore('Restore accessibility defaults', GROUPS.access),
    ],
  }),
  credits: () => ({
    title: 'CREDITS',
    wide: 280,
    help: false,
    rows: [
      { label: 'JUMP · The Unending Works', header: true },
      { label: 'Game design, code and levels', value: 'the JUMP project', dim: true },
      { label: 'Pixel art', value: 'made for this project', dim: true },
      { label: 'Music and sound', value: 'synthesised live', dim: true },
      { label: 'Typeface', value: "your system's monospace", dim: true },
      { label: 'No third-party art, music or fonts are used.', dim: true },
      { label: 'Back', run: () => null, back: true },
    ],
  }),
  devtools: ({ world, actions }) => {
    const d = actions.dev;
    return {
      title: 'DEVELOPER TOOLS · TRAINING ROOM',
      wide: 290,
      rows: [
        { label: 'Go to station', value: world.station ? `at ${world.station}` : '›', action: 'stations', help: 'Teleport to a training station (weapons, movement, hazards, dummies).' },
        { label: 'Refill weapons, dash, cooldowns', run: () => d.refill(), help: 'Everything ready to use again.' },
        { label: 'Reset dummies and targets', run: () => d.resetTargets(), help: 'Targets back to full and hit counters cleared.' },
        { label: 'Turret emitters', value: ON(world.turretsOn), run: () => d.turrets(), adjust: () => d.turrets(), help: 'Turrets that fire at you (practice deflects and dodges).' },
        { label: 'Hitboxes', value: ON(world.debug.on && world.debug.hitboxes), run: () => d.hitboxes(), adjust: () => d.hitboxes(), help: 'Shows collision boxes, the dash path and the aim line.' },
        { label: 'Movement diagnostics', value: ON(world.debug.on && world.debug.page === 'main'), run: () => d.page('main'), adjust: () => d.page('main'), help: 'Speeds, timers, ground state, trail (the debug overlay).' },
        { label: 'Controller diagnostics', value: ON(world.debug.on && world.debug.page === 'pad'), run: () => d.page('pad'), adjust: () => d.page('pad'), help: 'Live stick and button readout, layout, deadzone.' },
        { label: 'Camera', value: d.cameraLabel(), adjust: dir => d.camera(dir), run: () => d.camera(1), help: 'Camera comparison modes (this session only). D is the approved default.' },
        { label: 'HUD layout', value: d.hudLabel(), adjust: dir => d.hud(dir), run: () => d.hud(1), help: 'HUD comparison modes (this session only). C is the approved default.' },
        { label: 'Weapon cooldowns', value: d.cooldownLabel(), adjust: () => d.cooldown(), run: () => d.cooldown(), help: 'Tuning (this session only, never saved).' },
        { label: 'Sword dash momentum', value: d.momentumLabel(), adjust: () => d.momentum(), run: () => d.momentum(), help: 'Tuning (this session only, never saved).' },
        { label: 'Machine gun in the air', value: d.mgLabel(), adjust: () => d.mg(), run: () => d.mg(), help: 'Tuning (this session only, never saved).' },
        { label: 'Restore tuning defaults', run: () => d.resetTuning(), help: 'Camera D, HUD C and the approved tuning.' },
      ],
    };
  },
};

export function page(name, ctx) {
  const pg = (PAGES[name] || PAGES.settings)(ctx);
  // A 'back' row (credits) behaves like the back button.
  for (const r of pg.rows) if (r.back) r.run = () => { ctx.menu.backRequested = true; };
  return pg;
}
