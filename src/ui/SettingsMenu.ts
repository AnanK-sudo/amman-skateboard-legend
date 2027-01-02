import { Screen } from './Screen';
import { speak, spoken, type Language } from './language';
import { button, el } from './dom';
import { isTouch } from './TouchControls';
import { VIEW_NAMES } from '@/player/cameraViews';
import { ClipCamera } from '@/core/ClipRecorder';
import { GamepadInput } from '@/core/Gamepad';
import { isApplePhone } from '@/core/Haptics';
import type { Quality, Settings, SettingsData } from '@/core/Settings';

const QUALITIES: [Quality, string][] = [['auto', 'Auto'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']];

const LANGUAGES: [Language, string][] = [['en', 'English'], ['ar', 'العربية']];

export class SettingsMenu extends Screen {
  /** Of no use to keys */
  private readonly forSticks: HTMLElement[];

  /** tryVibration: a landing, for the hand */
  constructor(settings: Settings, onDone: () => void, tryVibration: () => void = () => {}) {
    super('settings', 'Settings');
    this.setOnBack(onDone);

    const slider = (label: string, key: 'sound' | 'music' | 'wide', [min, max, step] = [0, 1, 0.05]) => {
      const input = el('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(settings.values[key]) });
      input.setAttribute('aria-label', label);
      input.addEventListener('input', () => settings.set(key, Number(input.value)));
      return el('div.set', null, label, input);
    };
    const choice = <K extends keyof SettingsData>(label: string, key: K, options: [SettingsData[K], string][]) => {
      const chips = options.map(([value, text]) => {
        const chip = el('button.chip', { type: 'button' }, text);
        chip.setAttribute('aria-pressed', String(settings.values[key] === value));
        chip.addEventListener('click', () => {
          settings.set(key, value);
          for (const c of chips) c.setAttribute('aria-pressed', String(c === chip));
        });
        return chip;
      });
      return el('div.set', null, label, el('div.row', null, ...chips));
    };
    const onOff = (label: string, key: 'trickCamera' | 'blur' | 'slowMotion' | 'hints' | 'vibration' | 'ghost' | 'steerHelp' | 'clips') => choice(label, key, [[true, 'On'], [false, 'Off']]);

    const vibration = onOff(isTouch() ? 'Vibration' : 'Gamepad vibration', 'vibration'), steerHelp = onOff('Steering help', 'steerHelp');
    this.forSticks = [vibration, steerHelp];
    vibration.querySelector('.row')!.append(el('button.chip', { type: 'button', onclick: () => window.setTimeout(tryVibration, 1000) }, 'Try it'));

    this.root.append(el('div.panel', null,
      el('h2', null, 'Settings'),
      el('div.set', null, 'Language', el('div.row', null, ...LANGUAGES.map(([id, name]) => {
        const chip = el('button.chip', { type: 'button', onclick: () => { if (id !== spoken()) speak(id); } }, name);
        chip.setAttribute('aria-pressed', String(id === spoken()));
        return chip;
      }))),
      slider('Sound', 'sound'),
      slider('Music', 'music'),
      ...(isTouch() ? [
        choice('Turning', 'turning', [['calm', 'Calm'], ['normal', 'Normal'], ['sharp', 'Sharp']]),
        choice('Stick', 'stickFixed', [[false, 'Under your thumb'], [true, 'Fixed']]),
      ] : []),
      steerHelp,
      choice('Light', 'time', [['auto', 'Amman now'], ['day', 'Day'], ['sunset', 'Sunset'], ['night', 'Night']]),
      choice('Camera', 'view', VIEW_NAMES),
      choice('Camera height', 'height', [['low', 'Low'], ['normal', 'Normal'], ['high', 'High']]),
      slider('Width of view', 'wide', [-6, 14, 1]),
      onOff('Camera moves for tricks', 'trickCamera'),
      choice('Camera shake', 'shake', [[0, 'Off'], [0.5, 'Gentle'], [1, 'Full']]),
      choice('Picture', 'quality', QUALITIES),
      onOff('Motion blur', 'blur'),
      onOff('Slow motion', 'slowMotion'),
      vibration,
      onOff('Hints', 'hints'),
      onOff('Ghost of your best run', 'ghost'),
      ...(ClipCamera.kind ? [onOff('Record your best combo', 'clips')] : []),
      el('div.spacer'),
      el('p', null, 'Auto lowers the picture quality only when the game runs slow.'),
      ...(isApplePhone() ? [el('p', null, 'Try it shakes the phone after a second. If you feel nothing, your iPhone does not let games do it.')] : []),
      button('Done', onDone),
    ));
  }

  override show(): void {
    for (const row of this.forSticks) row.hidden = !isTouch() && !GamepadInput.connected;
    super.show();
  }
}
