/**
 * @license
 * Copyright (C) 2020, 2021, 2022, 2023, 2024  WofWca <wofwca@protonmail.com>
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

import { requestIdleCallbackPolyfill } from './helpers';

type HTMLElementTagNameMapUppercase = {
  [P in Uppercase<keyof HTMLElementTagNameMap>]: HTMLElementTagNameMap[Lowercase<P>]
}

/**
 * Recursively searches for media elements inside an element and its shadow roots.
 */
function findMediaElementsInShadowDOM<T extends keyof HTMLElementTagNameMapUppercase>(
  root: Element | Document | ShadowRoot,
  tagNames: Array<T>,
): Array<HTMLElementTagNameMapUppercase[T]> {
  const elements: Array<HTMLElementTagNameMapUppercase[T]> = [];
  
  // Search in the current root using querySelectorAll for uniformity
  for (const tagName of tagNames) {
    const selector = tagName.toLowerCase();
    const found = root.querySelectorAll(selector) as NodeListOf<HTMLElementTagNameMapUppercase[typeof tagName]>;
    elements.push(...found);
  }
  
  // Recursively search in shadow roots
  const allElements = root.querySelectorAll('*');
  for (const el of allElements) {
    if (el.shadowRoot) {
      elements.push(...findMediaElementsInShadowDOM(el.shadowRoot, tagNames));
    }
  }
  
  return elements;
}

/**
 * Observe a shadow root for changes and discover new media elements.
 */
function observeShadowRoot<T extends keyof HTMLElementTagNameMapUppercase>(
  shadowRoot: ShadowRoot,
  tagNames: Array<T>,
  onNewElements: (elements: Array<HTMLElementTagNameMapUppercase[T]>) => void,
  observedShadowRoots: WeakSet<ShadowRoot>,
  mutationObserver: MutationObserver,
): void {
  if (observedShadowRoots.has(shadowRoot)) {
    return;
  }
  observedShadowRoots.add(shadowRoot);
  
  // Find existing elements in this shadow root
  const existingElements = findMediaElementsInShadowDOM(shadowRoot, tagNames);
  if (existingElements.length) {
    onNewElements(existingElements);
  }
  
  // Observe the shadow root for changes
  mutationObserver.observe(shadowRoot, {
    subtree: true,
    childList: true,
  });
}

/**
 * Watch the document and call `onNewElements` with the list of new elements every time they get
 * inserted in the document. When it is fist called, all the elements that are already
 * in the document will be passed to `onNewElements`.
 * The same element may be passed to `onNewElements` several times.
 * Supports elements inside Shadow DOM (e.g., YouTube embeds).
 * @param tagNames - list of _uppercase_ tag names.
 * If it is mutated, it will only affect future DOM changes, it won't
 * search for all the exisiting elements again.
 * @returns the `stopWatching` function, the destructor
 */
export default function watchAllElements<T extends keyof HTMLElementTagNameMapUppercase>(
  tagNames: Array<T>,
  onNewElements: (elements: Array<HTMLElementTagNameMapUppercase[T]>) => void,
): () => void {
  const observedShadowRoots = new WeakSet<ShadowRoot>();
  
  // Find all existing elements including those in shadow DOMs
  const existingElements = findMediaElementsInShadowDOM(document, tagNames);
  if (existingElements.length) {
    onNewElements(existingElements);
  }
  
  // Peeked at https://github.com/igrigorik/videospeed/blob/a25373f1d831fe06430c2e9e87dc1bd1aabd25b1/inject.js#L631
  function handleMutations(mutations: MutationRecord[]) {
    // TODO perf: reduce the amount of allocations. Although an average page shouldn't
    // have enough media elements for this to be a problem
    const newElements: Array<HTMLElementTagNameMapUppercase[T]> = [];
    for (const m of mutations) {
      if (m.type !== 'childList') {
        continue;
      }
      for (const node_ of m.addedNodes) {
        if (node_.nodeType !== Node.ELEMENT_NODE) {
          continue;
        }
        // https://developer.mozilla.org/en-US/docs/Web/API/Node/nodeType#node.element_node
        // https://dom.spec.whatwg.org/#ref-for-element%E2%91%A2%E2%91%A0
        const node = node_ as Element;

        // Keep in mind that the same element may get removed then added to the tree again. This is handled
        // inside `handleNewElements` (`this.handledElements.has(el)`).
        // Also the fact that we have an array of `addedNodes` in an array of mutations may mean (idk actually)
        // that we can have duplicate nodes in the array, which currently is fine thanks to
        // `this.handledElements.has(el)`.
        // `node.tagName` is why we need `tagNames` to be uppercase.
        if ((tagNames as string[]).includes(node.tagName)) {
          newElements.push(node as HTMLElementTagNameMapUppercase[typeof tagNames[number]]);
        } else {
          // Search for media elements inside the added node (including its shadow DOMs)
          newElements.push(...findMediaElementsInShadowDOM(node, tagNames));
          
          // Also check if this element has a shadow root and observe it
          if (node.shadowRoot) {
            observeShadowRoot(
              node.shadowRoot,
              tagNames,
              onNewElements,
              observedShadowRoots,
              mutationObserver,
            );
          }
          
          // Check all descendants for shadow roots
          const elementsWithShadowRoots = node.querySelectorAll('*');
          for (const el of elementsWithShadowRoots) {
            if (el.shadowRoot) {
              observeShadowRoot(
                el.shadowRoot,
                tagNames,
                onNewElements,
                observedShadowRoots,
                mutationObserver,
              );
            }
          }
        }
      }
      // TODO should we also manually detach from removed nodes? If so, this is probably to be done in
      // `AllMediaElementsController.ts`. But currently it is made so that there's at most one Controller
      // (attached to just one element), so it's fine.
    }
    if (newElements.length) {
      onNewElements(newElements);
    }
  }
  const handleMutationsOnIdle =
    (mutations: MutationRecord[]) => requestIdleCallbackPolyfill(
      () => handleMutations(mutations),
      { timeout: 5000 },
    );
  const mutationObserver = new MutationObserver(handleMutationsOnIdle);
  mutationObserver.observe(document, {
    subtree: true,
    childList: true, // Again, why `subtree: true` is not enough here?
  });
  
  // Also observe existing shadow roots in the document
  const existingShadowRoots = document.querySelectorAll('*');
  for (const el of existingShadowRoots) {
    if (el.shadowRoot) {
      observeShadowRoot(
        el.shadowRoot,
        tagNames,
        onNewElements,
        observedShadowRoots,
        mutationObserver,
      );
    }
  }
  
  return () => mutationObserver.disconnect();
}
