// District B rooms (placeholder geometry: hollow cells joined; replaced by the authored rooms).
import { room } from './world.mjs';
import { blank } from './placeholder.mjs';
for (const id of ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8']) blank(room(id));
