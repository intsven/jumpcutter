<!--
Copyright (C) 2021, 2022  WofWca <wofwca@protonmail.com>

This file is part of Jump Cutter Browser Extension.

Jump Cutter Browser Extension is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

Jump Cutter Browser Extension is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with Jump Cutter Browser Extension.  If not, see <https://www.gnu.org/licenses/>.
-->

<script lang="ts">
import { createEventDispatcher } from 'svelte';
import { Settings, ControllerKind_CLONING, ControllerKind_STRETCHING, } from '@/settings';
import type { TelemetryMessage } from '@/entry-points/content/AllMediaElementsController';
import { assertNever, getMessage } from '@/helpers';
import { isMobile } from '@/helpers/isMobile';
import { browserOrChrome } from '@/webextensions-api-browser-or-chrome';

export let settings: Pick<Settings,
  'experimentalControllerType'
  | 'popupChartWidthPx'
  | 'dontAttachToCrossOriginMedia'
  | 'crossOriginMediaHandling'
>;
export let latestTelemetryRecord: Pick<TelemetryMessage,
  'createMediaElementSourceCalledForElement'
  | 'elementCurrentSrc'
>;

const dispatch = createEventDispatcher();
function onCrossOriginMediaHandlingChange(e: Event) {
  const value = (e.target as HTMLSelectElement).value as Settings['crossOriginMediaHandling'];
  // For backward compatibility, also update dontAttachToCrossOriginMedia
  const dontAttach = value === 'auto';
  dispatch('crossOriginMediaHandlingChange', { crossOriginMediaHandling: value, dontAttachToCrossOriginMedia: dontAttach });
}
</script>

<section
  style={
    'margin: 1rem 0 0.25rem 0;'
    + 'text-align: center;'
    + 'text-align: center;'
    + `width: ${settings.popupChartWidthPx}px`
  }
>
  ⚠️
  {#each (
    getMessage(
      'mediaUnsupported',
      settings.experimentalControllerType === ControllerKind_STRETCHING
      ? getMessage('couldGetMuted')
      : settings.experimentalControllerType === ControllerKind_CLONING
      ? getMessage('silenceSkippingWontWork')
      : assertNever(settings.experimentalControllerType)
    ).split('**')
  ) as part, i}
    {#if i !== 1}
      <span>{part}</span>
    {:else}
      <i>{part}</i>
    {/if}
  {/each}
  <!-- Actually currently `.elementLikelyCorsRestricted === true` guarantees the presence
  of `elementCurrentSrc`, but let's future-prove it. -->
  {#if latestTelemetryRecord.elementCurrentSrc}
    <!-- Set `noreferrer` just for additional "privacy" and stuff. Don't really know what I'm doing.
    Also `nofollow` is pointless, but it's canonical, so I let it be.
    Also `noopener` is implied with `target="_blank"` but idk, maybe something will change
    in the future. -->
    <!-- Added `title` because at least in Chromium it doesn't show the link's href on the screen when
    you hover over it or focus. But they always can rightclick -> copy link address.
    TODO there's probably a better way. -->
    <a
      href={latestTelemetryRecord.elementCurrentSrc}
      target="_blank"
      rel="external nofollow noreferrer noopener"
      title={latestTelemetryRecord.elementCurrentSrc}

      on:click={!isMobile
        ? undefined
        : (e) => {
          e.preventDefault();
          browserOrChrome.tabs.create({
            url: latestTelemetryRecord.elementCurrentSrc
          });
          window.close();
        }
      }
    >{getMessage('tryOpeningDirectly')}</a>

    <br>
    {getMessage('or')}
  {:else}
    <br>
  {/if}
  <div style="display: flex; flex-direction: column; align-items: center; gap: 0.5rem; margin-top: 0.5rem;">
    <label style="font-weight: bold;">Cross-origin media handling:</label>
    <select
      value={settings.crossOriginMediaHandling}
      on:change={onCrossOriginMediaHandlingChange}
      style="padding: 0.25rem; min-width: 200px;"
    >
      <option value="auto">
        Auto (safe, may skip silence on some embeds)
      </option>
      <option value="alwaysStretching">
        Always stretch (may mute audio)
      </option>
      <option value="tryStretchingWithFallback">
        Try stretch with fallback (experimental)
      </option>
    </select>
    <small style="color: #666; max-width: 280px;">
      {#if settings.crossOriginMediaHandling === 'auto'}
        Uses safe mode. Silence skipping may not work on cross-origin media like YouTube embeds.
      {:else if settings.crossOriginMediaHandling === 'alwaysStretching'}
        Forces silence skipping on all media. Audio may be muted if CORS headers are not set.
      {:else}
        Tries silence skipping first. Falls back to safe mode if audio gets muted.
      {/if}
    </small>
  </div>
  {#if settings.crossOriginMediaHandling === 'alwaysStretching' && latestTelemetryRecord.createMediaElementSourceCalledForElement}
    <br>
    <span>⚠️ {getMessage('refreshIfMuted')}.</span>
  {/if}
</section>
