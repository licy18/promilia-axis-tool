import {defineConfig} from '@playwright/test';
import production from './playwright.cn-boss.config.js';
export default defineConfig({...production,testMatch:'cn-boss-smooth-drag.spec.js',timeout:90000,reporter:[['list']]});
