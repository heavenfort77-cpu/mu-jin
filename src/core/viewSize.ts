// The logical width of the game view right now, px (batch 141, owner 2026-12-15: on phones
// the picture fills the screen's width). CONFIG.view.width stays the design width that rooms
// and the cold open's stage are laid out in; on a touch screen wider than 16:9 the view shows
// more of the room instead of leaving black at the sides. Set by View.fit (load, resize).
import { CONFIG } from '../config';

export const VS = { w: CONFIG.view.width as number };
