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
import requestIdlePromise from './helpers/requestIdlePromise';
import { getPageUrlKey, setCachedUrlKey } from '@/settings/getPageUrlKey';

(async function () { // Just for top-level `await`

async function importAndInit() {
  const init = (await import(
    /* webpackExports: ['default'] */
    './init'
  )).default
  await requestIdlePromise({ timeout: 5000 })
  init();
}

try {
  const tabUrl = await (browserOrChrome.runtime.sendMessage as any)('getTabUrl');
  if (tabUrl) {
    setCachedUrlKey(getPageUrlKey(tabUrl));
  }
} catch (e) {
  // Ignored
}

const keys: Partial<Settings> = { enabled: enabledSettingDefaultValue, enabledPageUrls: {} } as const;
const currentSettings = (await browserOrChrome.storage[mainStorageAreaName].get(keys)) as Settings;
const isEnabledForThisPage = (s: Pick<Settings, 'enabled'|'enabledPageUrls'>) => 
  s.enabled && (s.enabledPageUrls?.[getPageUrlKey()] ?? false);

if (isEnabledForThisPage(currentSettings)) {
  importAndInit();
}
// Not using `addOnStorageChangedListener` from '@/settings' because it's heavy because of `filterOutUnchangedValues`.
// TODO use it when (if?) it's gone.
browserOrChrome.storage.onChanged.addListener(function (changes: MyStorageChanges, areaName) {
  if (areaName !== mainStorageAreaName) {
    return;
  }
  const oldEnabled = isEnabledForThisPage(currentSettings);
  
  if (changes.enabled) {
    currentSettings.enabled = changes.enabled.newValue ?? currentSettings.enabled;
  }
  if (changes.enabledPageUrls) {
    currentSettings.enabledPageUrls = changes.enabledPageUrls.newValue ?? currentSettings.enabledPageUrls;
  }
  
  const newEnabled = isEnabledForThisPage(currentSettings);

  if (newEnabled === true && oldEnabled === false) {
    importAndInit();
  }
});

})();
