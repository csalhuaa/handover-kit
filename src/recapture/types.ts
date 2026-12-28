import type { Page } from 'playwright';
import type { Locale } from '../config.js';

export interface RecaptureViewport {
  width: number;
  height: number;
  /** Pixels per screen pixel of computer screenshots (default 2). */
  scale?: number;
}

export interface RecaptureRoleConfig {
  id: string;
  name: string;
  userEnv?: string;
  passwordEnv?: string;
}

export interface RecaptureAndroidConfig {
  package: string;
  activity?: string;
  launchUrl?: string;
  serial?: string;
  adb?: string;
  reverse?: number[];
  timezone?: string;
  demoMode?: boolean;
}

export interface RecaptureAppConfig {
  baseUrl?: string;
  viewport: RecaptureViewport;
  roles: RecaptureRoleConfig[];
  android?: RecaptureAndroidConfig;
}

export interface ShotClip {
  locator: string;
  padding?: number;
}

export interface CaptureShot {
  /** Overrides the device of the recipe. */
  device?: ShotDevice;
  name: string;
  path: string;
  before?: (page: Page) => Promise<void> | void;
  clip?: ShotClip;
  mask?: string[];
  /** Locator of the place to press: its box is recorded next to the screenshot, not drawn on it. */
  mark?: string;
  fullPage?: boolean;
  waitMs?: number;
}

/** Screen a web shot is taken on: `movil`/`phone` emulates a phone, `computadora`/`computer` is app.viewport. */
export type ShotDevice = 'movil' | 'phone' | 'computadora' | 'computer';

export interface CaptureRecipe {
  /** Device of its shots; a shot may override it. */
  device?: ShotDevice;
  platform?: 'web';
  role?: string;
  timeout?: number;
  maskColor?: string;
  shots: CaptureShot[];
}

export interface UiBounds {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface UiNode {
  text: string;
  contentDesc: string;
  resourceId: string;
  className: string;
  clickable: boolean;
  bounds: UiBounds;
  focused?: boolean;
  /** Bounds of the nearest clickable ancestor, only when this node itself is not clickable. */
  clickableAncestorBounds?: UiBounds;
}

export interface AndroidPoint {
  x: number;
  y: number;
}

export interface AndroidTapOptions {
  index?: number;
  timeout?: number;
}

export interface AndroidTypeOptions {
  sensitive?: boolean;
  /** Clears the focused field before typing. */
  clear?: boolean;
}

export interface AndroidLaunchOptions {
  /** Force-stops the app first (never clears data). */
  fresh?: boolean;
}

export interface AndroidDevice {
  tap(target: string | RegExp, options?: AndroidTapOptions): Promise<UiNode>;
  tapXY(x: number, y: number): Promise<void>;
  type(text: string, options?: AndroidTypeOptions): Promise<void>;
  back(): Promise<void>;
  scroll(direction: 'down' | 'up'): Promise<void>;
  waitFor(target: string | RegExp, options?: AndroidTapOptions): Promise<UiNode>;
  key(code: number | string): Promise<void>;
  draw(points: AndroidPoint[]): Promise<void>;
  launch(options?: AndroidLaunchOptions): Promise<void>;
  resetApp(): Promise<void>;
  hideKeyboard(): Promise<void>;
  clearText(): Promise<void>;
  dump(): Promise<UiNode[]>;
}

export interface AndroidCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AndroidCropText {
  text: string;
  padding?: number;
  /** Crop to the nearest clickable ancestor (card) instead of the matched node only. */
  container?: boolean;
}

export type AndroidShotCrop = AndroidCropRect | AndroidCropText;

export type AndroidMaskEntry = string | AndroidCropRect;

export interface AndroidCaptureShot {
  name: string;
  steps?: (device: AndroidDevice) => Promise<void> | void;
  waitMs?: number;
  crop?: AndroidShotCrop;
  mask?: AndroidMaskEntry[];
  /** Text, bounds or rectangle of the place to tap, recorded next to the screenshot. */
  mark?: AndroidMaskEntry;
  timeout?: number;
}

export interface AndroidCaptureRecipe {
  platform: 'android';
  role?: string;
  timeout?: number;
  maskColor?: string;
  /** false = do not force-stop and relaunch the app before this recipe file (default true). */
  fresh?: boolean;
  shots: AndroidCaptureShot[];
}

export type AnyCaptureRecipe = CaptureRecipe | AndroidCaptureRecipe;

export interface LoginCredentials {
  user: string;
  password: string;
}

export type LoginFn = (page: Page, credentials: LoginCredentials) => Promise<void> | void;

export type AndroidLoginFn = (
  device: AndroidDevice,
  credentials: LoginCredentials,
) => Promise<void> | void;

export interface LoginModule {
  login: LoginFn;
}

export type AdbSource = 'config' | 'HANDOVER_ADB' | 'ANDROID_HOME' | 'ANDROID_SDK_ROOT' | 'PATH';

export interface ResolvedAdb {
  path: string;
  source: AdbSource;
}

export interface AdbExecOptions {
  redact?: boolean;
  timeoutMs?: number;
}

export interface AdbExecResult {
  stdout: Buffer;
  stderr: string;
}

export type AdbExecutor = (
  bin: string,
  args: string[],
  options?: AdbExecOptions,
) => Promise<AdbExecResult>;

export interface RecaptureOptions {
  manualDir: string;
  app: RecaptureAppConfig;
  only?: string;
  role?: string;
  headless?: boolean;
  locale?: Locale;
  /** Web shots whose recipe says no device are taken on a phone (manual with view: phone). */
  phone?: boolean;
  adbExecutor?: AdbExecutor;
  adbEnv?: NodeJS.ProcessEnv;
  sleep?: (ms: number) => Promise<void>;
}

export interface RecaptureFailure {
  name: string;
  error: string;
}

export interface RecaptureResult {
  captured: string[];
  failed: RecaptureFailure[];
}
