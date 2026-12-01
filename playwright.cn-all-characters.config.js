import {defineConfig} from '@playwright/test';
import production from './playwright.cn-boss.config.js';
export default defineConfig({...production,testMatch:'cn-all-characters.spec.js',timeout:90000,
  reporter:[['list'],['json',{outputFile:process.env.PROMILIA_ALL_CHARACTER_OUTPUT??'work/cn-all-characters/browser.json'}]]});
