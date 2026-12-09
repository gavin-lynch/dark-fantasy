// The UI theme: the colours and font the HUD and the touch controls share, so
// a title restyles both in one place. PERIOD_THEME is the late-90s PlayStation
// menu look (bone-white bevels over ink, gold highlights).

export interface UiTheme {
  /** panel borders and body text */
  bone: string;
  /** the inner bevel, dim labels */
  boneDim: string;
  /** shadows, outlines, panel fills */
  ink: string;
  /** highlights: lit buttons, prompts, the selected */
  gold: string;
  /** life */
  blood: string;
  /** magic, collectables */
  soul: string;
  font: string;
}

export const PERIOD_THEME: UiTheme = {
  bone: "#f0e6d0",
  boneDim: "#8a7a66",
  ink: "#120a10",
  gold: "#ffd070",
  blood: "#d8303c",
  soul: "#7ae0ff",
  font: '"Press Start 2P", monospace',
};
