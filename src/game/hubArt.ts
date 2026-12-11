// The hub's box-prototype backdrop, shared by the cold open and the world so the hand-off
// after the imu line shows no jump: warm light, radiator, floor, Mu's door high on the
// right with its two cable plugs and cords (decisions 89, 98).

import { CONFIG } from '../config';

const C = CONFIG.coldOpen;

// @hot
export function drawHubBack(ctx: CanvasRenderingContext2D, floorY: number, roomW: number, roomH: number): number {
  ctx.fillStyle = C.colWarm;
  ctx.fillRect(40, floorY - 330, 380, 330);
  ctx.fillStyle = C.colRadiator;
  for (let i = 0; i < 9; i++) ctx.fillRect(70 + i * 32, floorY - 320, 22, 230);
  ctx.fillRect(70, floorY - 90, 8, 90);
  ctx.fillRect(326, floorY - 90, 8, 90);
  ctx.fillStyle = C.colFloor;
  ctx.fillRect(0, floorY, roomW, roomH - floorY);
  const dx = roomW - 220;
  const dy = floorY - 360;
  ctx.fillStyle = C.colDoor;
  ctx.fillRect(dx, dy, 150, 110);
  ctx.fillStyle = C.colCord;
  ctx.fillRect(dx - 160, dy + 30, 160, 3);
  ctx.fillRect(dx + 150, dy + 70, 60, 3);
  ctx.fillStyle = C.colPlug;
  ctx.fillRect(dx - 8, dy + 24, 16, 16);
  ctx.fillRect(dx + 142, dy + 64, 16, 16);
  return 19;
}
// @hot-end
