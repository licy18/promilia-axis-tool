import {defineConfig} from '@playwright/test';
import production from './playwright.cn-boss.config.js';
export default defineConfig({...production,testMatch:'cn-boss-live-drag.spec.js',timeout:90000,
  reporter:[['list'],['json',{outputFile:process.env.PROMILIA_LIVE_DRAG_OUTPUT??'work/cn-boss-release/live-drag-browser.json'}]]});
