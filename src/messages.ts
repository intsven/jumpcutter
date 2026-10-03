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

/**
 * The `type` of the message that is sent when the URL of a tab has changed without the documents
 * in it being reloaded (i.e. on a single page website).
 *
 * It is sent by the content script that has detected the change to the background script, which
 * forwards it to all the frames of the tab, because the content scripts in the other frames can't
 * detect the change themselves (their own URLs haven't changed).
 */
export const PAGE_URL_CHANGED_MESSAGE_TYPE = 'pageUrlChanged';
export interface PageUrlChangedMessage {
  type: typeof PAGE_URL_CHANGED_MESSAGE_TYPE,
  /** The new URL of the tab (i.e. of its top frame). */
  url: string,
}
