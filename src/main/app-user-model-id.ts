// Must match the installer identity; display branding must never change this value.
export const APP_USER_MODEL_ID = 'com.chatonsteroids.app';

export function configureAppUserModelId(app: { setAppUserModelId(id: string): void }, platform: NodeJS.Platform = process.platform): void {
  if (platform === 'win32') app.setAppUserModelId(APP_USER_MODEL_ID);
}
