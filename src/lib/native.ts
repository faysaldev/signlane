/** The phone app shows this same site and adds a small bridge. In a browser there is none. */
interface Listener { remove(): unknown }
interface Messaging { requestPermissions(): Promise<{ receive: string }>; getToken(): Promise<{ token: string }>; addListener(name: 'notificationActionPerformed', fn: (v: { notification?: { data?: { path?: string } } }) => void): Listener | Promise<Listener> }
interface AppBridge { getLaunchUrl(): Promise<{ url?: string } | undefined>; addListener(name: 'appUrlOpen', fn: (v: { url: string }) => void): Listener | Promise<Listener> }
interface Bridge { isNativePlatform(): boolean; Plugins: { /** Missing when the app was built without Firebase. */ FirebaseMessaging?: Messaging; App?: AppBridge } }
export const bridge = (): Bridge | null => { const c = (globalThis as { Capacitor?: Bridge }).Capacitor; return c?.isNativePlatform?.() ? c : null; };
/** Only paths inside this site, whatever an alert or a link says. */
export const ownPath = (p: unknown) => (typeof p === 'string' && /^\/(?![/\\])/.test(p) ? p : null);
