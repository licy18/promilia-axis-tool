import {defineConfig} from '@playwright/test';
import production from './playwright.cn-boss.config.js';
export default defineConfig({...production,testMatch:'cn-boss-editor-continuity.spec.js',timeout:90000,
  reporter:[['list'],['json',{outputFile:process.env.PROMILIA_EDITOR_OUTPUT??'work/cn-boss-release/editor-continuity/browser.json'}]]});
