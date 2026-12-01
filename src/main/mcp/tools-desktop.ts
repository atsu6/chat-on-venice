/** Platform-specific Desktop contracts share the same native execution owners. */
import type { SurfaceRegistrar } from './kernel.js';
import { registerMacOSDesktopTools, registerDesktopObservationTool } from './tools-desktop-macos.js';
import { registerWindowsDesktopTools } from './tools-desktop-windows.js';
import { registerBrowserTools } from './tools-browser.js';
import { desktopAutomationSupported } from '../platform.js';
import { guardDesktopTools } from './desktop-caller.js';
import { registerLinuxDesktopTools, registerLinuxDesktopObservationTool } from './tools-desktop-linux.js';

export function registerDesktopTools(reg: SurfaceRegistrar): void {
  registerBrowserTools(reg);
  if (process.platform === 'linux') registerLinuxDesktopTools(guardDesktopTools(reg));
  if (desktopAutomationSupported()) {
    // The browser tools keep their own identity rules; screen, mouse and keyboard need a known chat.
    const desktop = guardDesktopTools(reg);
    if (process.platform === 'win32') registerWindowsDesktopTools(desktop);
    else registerMacOSDesktopTools(desktop);
  }
}

/** Venice exposes one read-only vocabulary, not each platform's control surface. */
export function registerVeniceDesktopTools(reg: SurfaceRegistrar, platform: NodeJS.Platform = process.platform): void {
  if (platform === 'linux') registerLinuxDesktopObservationTool(guardDesktopTools(reg), 'observe');
  else if (desktopAutomationSupported(platform)) registerDesktopObservationTool(guardDesktopTools(reg));
}
