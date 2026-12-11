// District C rooms (placeholder geometry: hollow cells joined; replaced by the authored rooms).
import { room } from './world.mjs';
import { blank } from './placeholder.mjs';
for (const id of ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8']) blank(room(id));
