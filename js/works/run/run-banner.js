// The Works' room/district banner helper (one banner at a time on the run).
export const BANNER_TIME = 3.2;
export function banner(run, title, sub = '', time = BANNER_TIME) { run.banner = { title, sub, t: time, max: time }; }
