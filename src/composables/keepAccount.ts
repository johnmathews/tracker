import type { InjectionKey } from 'vue'

/**
 * Opens the keep dialog (KeepAccountDialog), which App mounts once for the signed-in app, outside
 * the pages: keeping stops sync for its request, and the page under the dialog shows "Loading"
 * meanwhile, so a dialog inside the page would go with it. DemoNotice's link calls it.
 */
export const OPEN_KEEP_ACCOUNT: InjectionKey<() => void> = Symbol('open-keep-account')
