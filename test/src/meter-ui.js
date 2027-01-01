/**
 * Segmented Green -> Yellow -> Red LED voice level meter component.
 */

import { levelToSegments } from './audio-utils.js';

/**
 * Creates a segmented LED bar inside the given container element.
 * @param {HTMLElement} container
 * @param {number} totalSegments
 */
export function createMeter(container, totalSegments = 16) {
  container.innerHTML = '';
  container.classList.add('vu-meter');

  const bars = [];
  for (let i = 0; i < totalSegments; i += 1) {
    const bar = document.createElement('div');
    const ratio = (i + 1) / totalSegments;
    let colorClass = 'vu-green';
    if (ratio > 0.8) {
      colorClass = 'vu-red';
    } else if (ratio > 0.6) {
      colorClass = 'vu-yellow';
    }
    bar.className = `vu-bar ${colorClass}`;
    container.appendChild(bar);
    bars.push(bar);
  }

  const gateMarker = document.createElement('div');
  gateMarker.className = 'vu-gate-marker hidden';
  container.appendChild(gateMarker);

  return {
    update(level) {
      const { activeCount } = levelToSegments(level, totalSegments);
      for (let i = 0; i < bars.length; i += 1) {
        bars[i].classList.toggle('active', i < activeCount);
      }
    },
    setGateMarker(threshold) {
      if (!threshold || threshold <= 0) {
        gateMarker.classList.add('hidden');
        return;
      }
      gateMarker.classList.remove('hidden');
      const pct = Math.max(0, Math.min(100, threshold * 100));
      gateMarker.style.left = `${pct}%`;
    },
    reset() {
      for (let i = 0; i < bars.length; i += 1) {
        bars[i].classList.remove('active');
      }
    }
  };
}
