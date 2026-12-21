import type { Page } from 'playwright';
import type { Locale } from '../config.js';

export interface RecaptureViewport {
  width: number;
  height: number;
}

export interface RecaptureRoleConfig {
  id: string;
  name: string;
  userEnv?: string;
  passwordEnv?: string;
}

export interface RecaptureAppConfig {
  baseUrl: string;
  viewport: RecaptureViewport;
  roles: RecaptureRoleConfig[];
}

export interface ShotClip {
  locator: string;
  padding?: number;
}

export interface CaptureShot {
  name: string;
  path: string;
  before?: (page: Page) => Promise<void> | void;
  clip?: ShotClip;
  mask?: string[];
  fullPage?: boolean;
  waitMs?: number;
}

export interface CaptureRecipe {
  role?: string;
  timeout?: number;
  maskColor?: string;
  shots: CaptureShot[];
}

export interface LoginCredentials {
  user: string;
  password: string;
}

export type LoginFn = (page: Page, credentials: LoginCredentials) => Promise<void> | void;

export interface LoginModule {
  login: LoginFn;
}

export interface RecaptureOptions {
  manualDir: string;
  app: RecaptureAppConfig;
  only?: string;
  role?: string;
  headless?: boolean;
  locale?: Locale;
}

export interface RecaptureFailure {
  name: string;
  error: string;
}

export interface RecaptureResult {
  captured: string[];
  failed: RecaptureFailure[];
}
