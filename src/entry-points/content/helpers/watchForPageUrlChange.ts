/**
 * @license
 * Copyright (C) 2026  WofWca <wofwca@protonmail.com>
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

const URL_POLL_INTERVAL_MS = 500;

/**
 * Calls `onUrlChange` every time the URL of the current document changes without the document
 * being reloaded (which is what happens on single page websites).
 *
 * Neither `history.pushState()` nor `history.replaceState()` fire any event, and overriding them
 * from here wouldn't affect the website's calls anyway, because this script runs in an isolated
 * world (https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts#isolated_world),
 * hence the polling. The `popstate` and `hashchange` events, on the other hand, are dispatched by
 * the browser itself, so they do reach us, which makes the detection faster for back/forward
 * navigations and hash changes.
 *
 * @returns the `stopWatching` function, the destructor.
 */
export default function watchForPageUrlChange(onUrlChange: () => void): () => void {
  let lastUrl = location.href;
  const checkForUrlChange = () => {
    if (location.href === lastUrl) {
      return;
    }
    lastUrl = location.href;
    onUrlChange();
  };

  window.addEventListener('popstate', checkForUrlChange);
  window.addEventListener('hashchange', checkForUrlChange);
  // The tab may have been in the background (where our timer is throttled) when the URL changed,
  // so let's also check as soon as it becomes visible again.
  document.addEventListener('visibilitychange', checkForUrlChange);

  // Timers in hidden tabs get throttled by the browser, but that's fine - the user can't interact
  // with a hidden tab anyway.
  // Chained `setTimeout` (instead of `setInterval`) so that the checks don't pile up if they ever
  // take longer than the interval.
  let timeoutId: ReturnType<typeof setTimeout>;
  const scheduleNextCheck = () => {
    timeoutId = setTimeout(() => {
      checkForUrlChange();
      scheduleNextCheck();
    }, URL_POLL_INTERVAL_MS);
  };
  scheduleNextCheck();

  return () => {
    clearTimeout(timeoutId);
    window.removeEventListener('popstate', checkForUrlChange);
    window.removeEventListener('hashchange', checkForUrlChange);
    document.removeEventListener('visibilitychange', checkForUrlChange);
  };
}
