// District A rooms (placeholder geometry: hollow cells joined; replaced by the authored rooms).
import { room } from './world.mjs';
import { blank } from './placeholder.mjs';
for (const id of ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8']) blank(room(id));
