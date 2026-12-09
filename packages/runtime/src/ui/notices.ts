// The passing words the HUD shows on its own clock: a toast in the corner, a
// place's card, a remark in a small box. Each lives in the title's state with
// a time left; the tick takes it down when that runs out.
import type { HudAreaCard, HudBark } from "./hud-types.ts";

export const TOAST_TTL = 2.2;

export interface NoticeState {
  toast: string | null;
  toastT: number;
  area?: HudAreaCard | null;
  bark?: HudBark | null;
}

export function showToast(
  state: NoticeState,
  msg: string | null,
  ttl = TOAST_TTL
) {
  state.toast = msg;
  state.toastT = ttl;
}

/** a remark, unless another is still being said; whether it was shown */
export function showIfIdle(state: NoticeState, bark: HudBark) {
  if (state.bark) {
    return false;
  }
  state.bark = bark;
  return true;
}

/** a notice with its time run down by dt: null once it is out */
export function tickNotice<T extends { t: number }>(
  notice: T | null | undefined,
  dt: number
) {
  if (!notice) {
    return notice;
  }
  notice.t -= dt;
  return notice.t <= 0 ? null : notice;
}
