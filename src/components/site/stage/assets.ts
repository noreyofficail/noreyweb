/* The stage's files in public/stage are served with a year-long cache (next.config.ts), so a visitor
   downloads them once. Their URLs carry this version: change it whenever any file there changes,
   or returning visitors keep the old one. Kept apart from stage-scene.ts so the page can use it
   without loading three.js. */
export const STAGE_VERSION = "2";

export const asset = (file: string) => `/stage/${file}?v=${STAGE_VERSION}`;
