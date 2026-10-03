/**
 * @license
 * Copyright (C) 2020, 2021, 2022  WofWca <wofwca@protonmail.com>
 *
 * This file is part of Jump Cutter Browser Extension.
 *
 * Jump Cutter Browser Extension is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * Jump Cutter Browser Extension is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with Jump Cutter Browser Extension.  If not, see <https://www.gnu.org/licenses/>.
 */

import { enabledSettingDefaultValue, MyStorageChanges, Settings } from '@/settings';
import { mainStorageAreaName } from '@/settings/mainStorageAreaName';
import { browserOrChrome } from '@/webextensions-api-browser-or-chrome';
import { PAGE_URL_CHANGED_MESSAGE_TYPE, PageUrlChangedMessage } from '@/messages';
import requestIdlePromise from './helpers/requestIdlePromise';
import watchForPageUrlChange from './helpers/watchForPageUrlChange';
import { getPageUrlKey, setCachedUrlKey } from '@/settings/getPageUrlKey';

(async function () { // Just for top-level `await`

async function importAndInit() {
  const init = (await import(
    /* webpackExports: ['default'] */
    './init'
  )).default
  await requestIdlePromise({ timeout: 5000 })
  return await init();
}

/**
 * Updates the cached page URL key (`getPageUrlKey()`).
 * The key is based on the URL of the tab, not of this frame (which may be an iframe), so frames
 * other than the top one have to ask the background script for it.
 */
async function refreshUrlKey() {
  if (window.top === window) {
    // The URL of the top frame is the tab's URL, and, unlike the background script's
    // `sender.tab.url`, it's guaranteed to be up to date right after a navigation.
    setCachedUrlKey(getPageUrlKey(location.href));
    return;
  }
  try {
    const tabUrl = await (browserOrChrome.runtime.sendMessage as any)('getTabUrl');
    if (tabUrl) {
      setCachedUrlKey(getPageUrlKey(tabUrl));
    }
  } catch (e) {
    // Ignored
  }
}
await refreshUrlKey();

const keys: Partial<Settings> = { enabled: enabledSettingDefaultValue, enabledPageUrls: {} } as const;
const currentSettings = (await browserOrChrome.storage[mainStorageAreaName].get(keys)) as Settings;
const isEnabledForThisPage = (s: Pick<Settings, 'enabled'|'enabledPageUrls'>) =>
  s.enabled && (s.enabledPageUrls?.[getPageUrlKey()] ?? false);

let teardown: undefined | (() => void);
let startingP: undefined | Promise<void>;
// Whether the extension should currently be running on this page.
let shouldBeRunning = false;

async function start() {
  try {
    const stop = await importAndInit();
    if (shouldBeRunning) {
      teardown = stop;
    } else {
      // Got stopped (or the page has navigated to a page where we're not enabled) while starting.
      stop();
    }
  } finally {
    startingP = undefined;
  }
}

/**
 * Starts the extension if (and only if) it's currently enabled for this page, stops it otherwise.
 */
function reconcile() {
  shouldBeRunning = isEnabledForThisPage(currentSettings);
  if (shouldBeRunning) {
    if (teardown === undefined && startingP === undefined) {
      const p = start();
      startingP = p;
      // Prevent an unhandled rejection (e.g. if the import fails); a subsequent `reconcile()`
      // call will retry.
      p.catch(() => {});
    }
  } else {
    teardown?.();
    teardown = undefined;
  }
}

reconcile();

// Not using `addOnStorageChangedListener` from '@/settings' because it's heavy because of `filterOutUnchangedValues`.
// TODO use it when (if?) it's gone.
browserOrChrome.storage.onChanged.addListener(function (changes: MyStorageChanges, areaName) {
  if (areaName !== mainStorageAreaName) {
    return;
  }
  if (changes.enabled) {
    currentSettings.enabled = changes.enabled.newValue ?? currentSettings.enabled;
  }
  if (changes.enabledPageUrls) {
    currentSettings.enabledPageUrls = changes.enabledPageUrls.newValue ?? currentSettings.enabledPageUrls;
  }

  reconcile();
});

function notifyBackgroundOfPageUrlChange(url: string) {
  try {
    const message: PageUrlChangedMessage = { type: PAGE_URL_CHANGED_MESSAGE_TYPE, url };
    const result = (browserOrChrome.runtime.sendMessage as any)(message);
    // `sendMessage` returns a promise in some browsers and `undefined` in others.
    result?.catch?.(() => {
      // The background script is unavailable (e.g. the extension is being reloaded). Ignore.
    });
  } catch (e) {
    // Ignored, same as above.
  }
}

// The URL of the page may change without the document being reloaded (which is what happens on
// single page websites), in which case we need to re-check whether the extension is enabled for
// the new page.
watchForPageUrlChange(() => {
  if (window.top === window) {
    // The content scripts in the other frames of the tab can't detect this change themselves
    // (their own URLs haven't changed), so we ask the background script to notify them.
    notifyBackgroundOfPageUrlChange(location.href);
  }
  void refreshUrlKeyAndReconcile();
});

async function refreshUrlKeyAndReconcile() {
  await refreshUrlKey();
  reconcile();
}

// Sent by the background script when another frame in this tab has detected a page URL change.
browserOrChrome.runtime.onMessage.addListener((message: unknown) => {
  if (
    typeof message === 'object' && message !== null
    && (message as { type?: unknown }).type === PAGE_URL_CHANGED_MESSAGE_TYPE
  ) {
    const url = (message as Partial<PageUrlChangedMessage>).url;
    if (typeof url === 'string') {
      setCachedUrlKey(getPageUrlKey(url));
    }
    reconcile();
  }
});

})();
