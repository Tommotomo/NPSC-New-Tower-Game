/**
 * Shared local Tabler icon registry (LAICON 24x24 optical grid).
 * - Geometry: viewBox="0 0 24 24", optical padding 2px (live area 20x20)
 * - Stroke: unified via --ds-icon-stroke (1.75 default), round caps/joins
 * - Outline by default; Solid strictly limited to SOLID_ICON_NAMES allowlist.
 */
/*!
 * Tabler Icons, Copyright (c) 2020-2026 Paweł Kuna, MIT License.
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

export const SOLID_ICON_NAMES = Object.freeze([
  'play',
  'pause',
  'next',
  'prev',
  'stop',
  'location-filled',
  'star-filled',
  'heart-filled',
  'caret-down-filled',
]);

const solidSet = new Set(SOLID_ICON_NAMES);

const paths = {
  // Navigation & Direction
  'arrow-left': '<path d="M5 12h14M5 12l6 6M5 12l6-6"/>',
  'arrow-right': '<path d="M5 12h14M13 18l6-6M13 6l6 6"/>',
  'arrow-back-up': '<path d="M9 14l-4-4l4-4"/><path d="M5 10h11a4 4 0 1 1 0 8h-1"/>',
  'arrow-up-right': '<path d="M7 17L17 7M7 7h10v10"/>',
  'arrows-horizontal': '<path d="M7 8l-4 4l4 4"/><path d="M17 8l4 4l-4 4"/><path d="M3 12h18"/>',
  'arrows-sort': '<path d="M3 9l4-4l4 4M7 5v14"/><path d="M21 15l-4 4l-4-4M17 19V5"/>',
  'chevron-down': '<path d="M6 9l6 6l6-6"/>',
  'chevron-up': '<path d="M6 15l6-6l6 6"/>',
  'chevron-left': '<path d="M15 6l-6 6l6 6"/>',
  'chevron-right': '<path d="M9 6l6 6l-6 6"/>',
  'caret-down-filled': '<path d="M6 8h12a1 1 0 0 1 .8 1.6l-6 8a1 1 0 0 1-1.6 0l-6-8A1 1 0 0 1 6 8z"/>',

  // UI Actions & Controls
  'x': '<path d="M18 6l-12 12"/><path d="M6 6l12 12"/>',
  'plus': '<path d="M12 5v14M5 12h14"/>',
  'minus': '<path d="M5 12h14"/>',
  'check': '<path d="M5 12l5 5l10-10"/>',
  'menu': '<path d="M4 6h16M4 12h16M4 18h16"/>',
  'dots': '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  'dots-vertical': '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>',
  'grip-vertical': '<path d="M9 5h.01M9 9.5h.01M9 14h.01M9 18.5h.01M15 5h.01M15 9.5h.01M15 14h.01M15 18.5h.01"/>',
  'resize-handle': '<path d="M19 9l-10 10M19 15l-4 4"/>',
  'maximize': '<path d="M4 8V6a2 2 0 0 1 2-2h2M4 16v2a2 2 0 0 0 2 2h2M16 4h2a2 2 0 0 1 2 2v2M16 20h2a2 2 0 0 0 2-2v-2"/>',
  'search': '<circle cx="10" cy="10" r="6"/><path d="M15 15l5 5"/>',
  'filter': '<path d="M4 4h16v2.172a2 2 0 0 1-.586 1.414L15 12v7l-6 2v-8.5L4.52 7.572A2 2 0 0 1 4 6.227V4z"/>',
  'adjustments': '<path d="M4 7h9M17 7h3M4 17h3M11 17h9M13 4v6M7 14v6"/>',
  'settings': '<path d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 0 0-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 0 0-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 0 0-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 0 0-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 0 0 1.066-2.573c-.94-1.543.826-3.31 2.37-2.37c1 .608 2.296.07 2.572-1.065"/><path d="M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0"/>',
  'refresh': '<path d="M20 11a8.1 8.1 0 0 0-15.5-2m-.5-4v4h4"/><path d="M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4"/>',
  'send-2': '<path d="M4.698 4.034l16.302 7.966l-16.302 7.966a.503.503 0 0 1-.546-.124a.555.555 0 0 1-.12-.568l2.468-7.274l-2.468-7.274a.555.555 0 0 1 .12-.568a.503.503 0 0 1 .546-.124"/><path d="M6.5 12h14.5"/>',
  'edit': '<path d="M13 6l5 5M5 19l4-.5L19 8.5a2.8 2.8 0 0 0-4-4L5 14.5L4.5 19z"/>',
  'trash': '<path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  'copy': '<rect x="8" y="7" width="11" height="13" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h3"/>',
  'upload': '<path d="M12 16V4M7 9l5-5l5 5M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2"/>',
  'download': '<path d="M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2M7 11l5 5l5-5M12 4v12"/>',
  'pin': '<path d="M12 17v5M5 17h14M6 17v-3l2-2V6L7 5V3h10v2l-1 1v6l2 2v3"/>',
  'link': '<path d="M9 15l6-6"/><path d="M11 6l.463-.536a5 5 0 0 1 7.071 7.072L18 13"/><path d="M13 18l-.397.534a5.068 5.068 0 0 1-7.127 0a4.972 4.972 0 0 1 0-7.071L6 11"/>',
  'lock': '<rect x="5" y="11" width="14" height="10" rx="2"/><circle cx="12" cy="16" r="1"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  'key': '<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8l2 2l-2 2l1 1l-2 2l-1-1l-2 2"/>',
  'eye': '<path d="M10 12a2 2 0 1 0 4 0a2 2 0 0 0-4 0"/><path d="M21 12c-2.4 4-5.4 6-9 6c-3.6 0-6.6-2-9-6c2.4-4 5.4-6 9-6c3.6 0 6.6 2 9 6"/>',

  // Status & Feedback
  'info-circle': '<circle cx="12" cy="12" r="9"/><path d="M12 9h.01"/><path d="M11 12h1v4h1"/>',
  'alert-circle': '<circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/>',
  'alert-triangle': '<path d="M12 9v4"/><path d="M10.363 3.591L2.257 17.125a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636-2.87L13.637 3.59a1.914 1.914 0 0 0-3.274 0z"/><path d="M12 16h.01"/>',
  'circle-check': '<circle cx="12" cy="12" r="9"/><path d="M9 12l2 2l4-4"/>',
  'circle-x': '<circle cx="12" cy="12" r="9"/><path d="M10 10l4 4M14 10l-4 4"/>',
  'bell': '<path d="M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3H4a4 4 0 0 0 2-3v-3a7 7 0 0 1 4-6"/><path d="M9 17v1a3 3 0 0 0 6 0v-1"/>',
  'bulb': '<path d="M3 12h1m8-9v1m8 8h1m-15.4-6.4l.7.7m12.1-.7l-.7.7"/><path d="M9 16a5 5 0 1 1 6 0a3.5 3.5 0 0 0-1 3a2 2 0 0 1-4 0a3.5 3.5 0 0 0-1-3"/><path d="M9.7 17h4.6"/>',

  // Media & Audio
  'music': '<path d="M9 18V5l12-2v13M9 9l12-2M6 21a3 3 0 1 0 0-6a3 3 0 0 0 0 6M18 19a3 3 0 1 0 0-6a3 3 0 0 0 0 6"/>',
  'vol': '<path d="M3 9h4l5-4v14l-5-4H3zM15 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12"/>',
  'mute': '<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6l-6 6"/>',
  'play': '<path d="M7 4l12 8l-12 8z"/>',
  'pause': '<path d="M6 5h4v14H6zm8 0h4v14h-4z"/>',
  'next': '<path d="M17 5h2v14h-2zM5 5l10 7l-10 7z"/>',
  'prev': '<path d="M5 5h2v14H5zM19 5l-10 7l10 7z"/>',
  'stop': '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  'repeat': '<path d="M18 4l3 3l-3 3M3 12v-1a4 4 0 0 1 4-4h14M6 20l-3-3l3-3m15-2v1a4 4 0 0 1-4 4H3"/>',
  'queue': '<path d="M3 6h18M3 12h12M3 18h8m7-6l4 3l-4 3z"/>',

  // Layout & Typography & Editor
  'layout-dashboard': '<rect x="4" y="4" width="6" height="8" rx="1"/><rect x="14" y="4" width="6" height="4" rx="1"/><rect x="14" y="12" width="6" height="8" rx="1"/><rect x="4" y="16" width="6" height="4" rx="1"/>',
  'layout-inside': '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M7 14h10M7 17h7"/>',
  'layout-outside': '<rect x="4" y="3" width="16" height="11" rx="2"/><path d="M5 18h14M5 21h10"/>',
  'panel-left': '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  'panel-right': '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
  'device-desktop': '<path d="M3 5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5"/><path d="M7 20h10"/><path d="M9 16v4"/><path d="M15 16v4"/>',
  'palette': '<path d="M12 21a9 9 0 0 1 0-18c4.97 0 9 3.582 9 8c0 1.06-.474 2.078-1.318 2.828c-.844.75-1.989 1.172-3.182 1.172h-2.5a2 2 0 0 0-1 3.75a1.3 1.3 0 0 1-1 2.25"/><path d="M7.5 10.5a1 1 0 1 0 2 0a1 1 0 1 0-2 0"/><path d="M11.5 7.5a1 1 0 1 0 2 0a1 1 0 1 0-2 0"/><path d="M15.5 10.5a1 1 0 1 0 2 0a1 1 0 1 0-2 0"/>',
  'typography': '<path d="M4 20h3"/><path d="M14 20h7"/><path d="M6.9 15h6.9"/><path d="M10.2 6.3l5.8 13.7"/><path d="M5 20l6-16h2l7 16"/>',
  'align-left': '<path d="M4 6h16"/><path d="M4 12h10"/><path d="M4 18h14"/>',
  'align-center': '<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>',
  'align-right': '<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>',
  'align-justified': '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h12"/>',
  'blockquote': '<path d="M6 15h4V9H5v5a4 4 0 0 1-2 4m13-3h4V9h-5v5a4 4 0 0 1-2 4"/>',
  'code': '<path d="M7 8l-4 4l4 4m10-8l4 4l-4 4m-4-12l-2 16"/>',
  'command': '<path d="M9 7v10a2 2 0 1 1-2-2h10a2 2 0 1 1-2 2V7a2 2 0 1 1 2 2H7a2 2 0 1 1 2-2"/>',
  'prompt': '<path d="M5 7l5 5l-5 5"/><path d="M13 17h6"/>',
  'git-branch': '<circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M6 9v6M18 9a6 6 0 0 1-6 6H6"/>',
  'photo-plus': '<path d="M4 4h10M4 4v16h16V10M4 16l5-5l5 5l3-3l3 3M17 4h6M20 1v6M8 7h.01"/>',
  'list-details': '<path d="M13 5h8"/><path d="M13 9h5"/><path d="M13 15h8"/><path d="M13 19h5"/><rect x="3" y="4" width="6" height="6" rx="1"/><rect x="3" y="14" width="6" height="6" rx="1"/>',

  // World, Time & Weather
  'world': '<circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M11.5 3a17 17 0 0 0 0 18M12.5 3a17 17 0 0 1 0 18"/>',
  'compass': '<path d="M8 16l2-6l6-2l-2 6l-6 2"/><path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0"/><path d="M12 3v2"/><path d="M12 19v2"/><path d="M3 12h2"/><path d="M19 12h2"/>',
  'map-pin': '<circle cx="12" cy="11" r="3"/><path d="M17.657 16.657L13.414 20.9a2 2 0 0 1-2.827 0l-4.244-4.243a8 8 0 1 1 11.314 0z"/>',
  'location-filled': '<path d="M20.891 2.006l.106-.006l.13.008l.09.016l.123.035l.107.046l.1.057l.09.067l.082.075l.052.059l.082.116l.052.096c.047.1.077.206.09.316l.005.106c0 .075-.008.149-.024.22l-.035.123l-6.532 18.077a1.55 1.55 0 0 1-1.409.903a1.547 1.547 0 0 1-1.329-.747l-.065-.127l-3.352-6.702l-6.67-3.336a1.55 1.55 0 0 1-.898-1.259l-.006-.149c0-.56.301-1.072.841-1.37l.14-.07l18.017-6.506l.106-.03l.108-.018z"/>',
  'calendar': '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M16 3v4M8 3v4M4 11h16M8 15h2M14 15h2M8 18h2"/>',
  'clock': '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
  'sun': '<path d="M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0"/><path d="M3 12h1m8-9v1m8 8h1m-9 8v1m-6.4-15.4l.7.7m12.1-.7l-.7.7m0 11.4l.7.7m-12.1-.7l-.7.7"/>',
  'moon': '<path d="M12 3c.132 0 .263 0 .393 0a7.5 7.5 0 0 0 7.92 12.446a9 9 0 1 1-8.313-12.454v.008"/>',
  'cloud': '<path d="M6.657 18c-2.572 0-4.657-2.007-4.657-4.483c0-2.475 2.085-4.482 4.657-4.482c.393-1.762 1.794-3.2 3.675-3.773c1.88-.572 3.956-.193 5.444 1c1.488 1.19 2.162 3.007 1.77 4.769h.99c1.913 0 3.464 1.56 3.464 3.486c0 1.927-1.551 3.487-3.465 3.487H6.657"/>',
  'cloud-rain': '<path d="M7 18a4.6 4.4 0 0 1 0-9a5 4.5 0 0 1 11 2h1a3.5 3.5 0 0 1 0 7"/><path d="M11 13v2m0 3v2m4-5v2m0 3v2"/>',
  'cloud-snow': '<path d="M7 18a4.6 4.4 0 0 1 0-9a5 4.5 0 0 1 11 2h1a3.5 3.5 0 0 1 0 7"/><path d="M11 15v.01m0 3v.01m0 3v.01m4-4v.01m0 3v.01"/>',
  'mist': '<path d="M5 5h3m4 0h9M3 10h11m4 0h1M5 15h5m4 0h7M3 20h9m4 0h3"/>',
  'wind': '<path d="M5 8h8.5a2.5 2.5 0 1 0-2.34-3.24"/><path d="M3 12h15.5a2.5 2.5 0 1 1-2.34 3.24"/><path d="M4 16h5.5a2.5 2.5 0 1 1-2.34 3.24"/>',
  'flame': '<path d="M12 12c2-2.96 0-7-1-8c0 3.038-1.773 4.741-3 6c-1.226 1.26-2 3.24-2 5a6 6 0 1 0 12 0c0-1.532-1.056-3.94-2-5c-1.786 3-2.791 3-4 2z"/>',

  // RPG Domain & Game Objects
  'sword': '<path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6"/><path d="M16 16l4 4"/><path d="M19 21l2-2"/>',
  'shield': '<path d="M12 3l7 3v5c0 4.5-3 8.5-7 10c-4-1.5-7-5.5-7-10V6l7-3z"/>',
  'target': '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  'leaf': '<path d="M5 19c2-6 5-9 11-11M5 19c9 2 15-4 14-14C10 4 4 10 5 19z"/>',
  'spark': '<path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3z"/>',
  'bolt': '<path d="M13 3l0 7l6 0l-8 11l0-7l-6 0l8-11z"/>',
  'crown': '<path d="M3 18h18l-1.5-10l-4.5 4l-3-6l-3 6l-4.5-4L3 18z"/><path d="M5 21h14"/>',
  'radar': '<path d="M12 3a9 9 0 1 0 9 9"/><path d="M12 7a5 5 0 1 0 5 5"/><path d="M12 12l6-6"/><circle cx="12" cy="12" r="1"/>',
  'diamond': '<path d="M6 5h12l3 5l-9 10l-9-10l3-5z"/><path d="M3 10h18M9 5l3 5l3-5M12 10v10"/>',
  'ring': '<circle cx="12" cy="14" r="6"/><path d="M9 5l3-2l3 2l-1.5 3h-3L9 5z"/>',
  'fuse': '<path d="M12 3l4 4l-4 4l-4-4z"/><path d="M6 13l4 4l-4 4l-4-4z"/><path d="M18 13l4 4l-4 4l-4-4z"/>',
  'scale': '<path d="M12 3v18"/><path d="M7 21h10"/><path d="M4 7l16 0"/><path d="M6 7l-2 6a3 3 0 0 0 6 0l-2-6"/><path d="M18 7l-2 6a3 3 0 0 0 6 0l-2-6"/>',
  'coins': '<path d="M9 14c0 1.657 2.686 3 6 3s6-1.343 6-3s-2.686-3-6-3s-6 1.343-6 3"/><path d="M9 14v4c0 1.656 2.686 3 6 3s6-1.344 6-3v-4"/><path d="M3 6c0 1.072 1.144 2.062 3 2.598s4.144.536 6 0c1.856-.536 3-1.526 3-2.598c0-1.072-1.144-2.062-3-2.598s-4.144-.536-6 0c-1.856.536-3 1.526-3 2.598"/><path d="M3 6v10c0 .888.772 1.45 2 2"/><path d="M3 11c0 .888.772 1.45 2 2"/>',
  'book': '<path d="M3 19a9 9 0 0 1 9 0a9 9 0 0 1 9 0"/><path d="M3 6a9 9 0 0 1 9 0a9 9 0 0 1 9 0"/><path d="M3 6v13M12 6v13M21 6v13"/>',
  'notebook': '<path d="M5 3h13a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM8 3v18M2 7h4M2 12h4M2 17h4M12 8h4M12 12h4"/>',
  'notes': '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7h6M9 11h6M9 15h4"/>',
  'file-description': '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6zM14 3v6h6M8 13h8M8 17h6"/>',
  'receipt': '<path d="M4 3h16v18l-2-1.5L16 21l-2-1.5L12 21l-2-1.5L8 21l-2-1.5L4 21V3z"/><path d="M8 8h8M8 12h8M8 16h3"/>',
  'bookmark': '<path d="M18 7v14l-6-4l-6 4V7a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4z"/>',
  'bookmarks': '<path d="M9 5V3h11v15l-4-3M4 7h11v15l-5.5-3L4 22z"/>',
  'bookmark-minus': '<path d="M18 7v14l-6-4l-6 4V5a2 2 0 0 1 2-2h5M16 3h6"/>',
  'star': '<path d="M12 3l2.78 5.63L21 9.54l-4.5 4.39l1.06 6.2L12 17.2l-5.56 2.93l1.06-6.2L3 9.54l6.22-.91L12 3z"/>',
  'star-filled': '<path d="M12 3l2.78 5.63L21 9.54l-4.5 4.39l1.06 6.2L12 17.2l-5.56 2.93l1.06-6.2L3 9.54l6.22-.91L12 3z"/>',
  'heart': '<path d="M12 20l-7.5-7.428A5 5 0 1 1 12 6.006a5 5 0 1 1 7.5 6.572L12 20z"/>',
  'heart-filled': '<path d="M12 20l-7.5-7.428A5 5 0 1 1 12 6.006a5 5 0 1 1 7.5 6.572L12 20z"/>',
  'users': '<path d="M9 7m-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0"/><path d="M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/><path d="M21 21v-2a4 4 0 0 0-3-3.85"/>',
  'users-plus': '<circle cx="9" cy="7" r="4"/><path d="M3 21v-2a6 6 0 0 1 12 0v2M16 3a4 4 0 0 1 0 8M20 14v6M17 17h6"/>',
  'chat': '<path d="M4 5h16v11H8l-4 4z"/><path d="M8 9h8M8 12h5"/>',
  'hand': '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12"/><path d="M11 11.5v-7a1.5 1.5 0 0 1 3 0V12"/><path d="M14 7.5a1.5 1.5 0 0 1 3 0V12"/><path d="M17 9.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-2a6 6 0 0 1-5-2.7L4 13a1.5 1.5 0 0 1 2.5-1.6L8 13"/>',
  'gift': '<path d="M3 8h18v4H3z"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5a2.5 2.5 0 0 1 0 5"/>',
  'package': '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5M16 5.25l-8 4.5"/>',
  'cup': '<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9z"/><path d="M16 10h2a2.5 2.5 0 0 1 0 5h-2"/><path d="M8 4v2M12 4v2"/>',
  'home': '<path d="M5 12H3l9-9l9 9h-2"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/><path d="M9 21v-6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v6"/>',
  'room': '<path d="M4 20h16M6 20V4h12v16m-4-9h1"/>',
  'stack': '<path d="M3 7l9-5l9 5l-9 5l-9-5zm0 5l9 5l9-5M3 17l9 5l9-5"/>',
  'paw': '<circle cx="8" cy="8" r="1.8"/><circle cx="16" cy="8" r="1.8"/><circle cx="5.2" cy="12.5" r="1.6"/><circle cx="18.8" cy="12.5" r="1.6"/><path d="M12 12c-2.6 0-5 2.2-5 4.6c0 1.4 1.1 2.4 2.5 2.4c1 0 1.7-.4 2.5-.4s1.5.4 2.5.4c1.4 0 2.5-1 2.5-2.4c0-2.4-2.4-4.6-5-4.6z"/>',
  'zzz': '<path d="M4 12h6l-6 8h6"/><path d="M14 4h6l-6 8h6"/>',
  'ghost': '<path d="M6 20V10a6 6 0 0 1 12 0v10l-3-2l-3 2l-3-2l-3 2zM10 10h.01M14 10h.01"/>',
  'brain': '<path d="M12 18V5M12 5a3 3 0 0 0-5.8-1A4 4 0 0 0 3 11a4 4 0 0 0 1.8 7.4A4 4 0 0 0 12 18a4 4 0 0 0 7.2.4A4 4 0 0 0 21 11a4 4 0 0 0-3.2-7A3 3 0 0 0 12 5M7 8a3 3 0 0 0 3 3M17 8a3 3 0 0 1-3 3M7 15a3 3 0 0 1 3 3M17 15a3 3 0 0 0-3 3"/>',
  'movie': '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 4v16M16 4v16M4 8h4M4 16h4M4 12h16M16 8h4M16 16h4"/>',

  // 바깥 마을 던전(물 · 숨 · 공기주머니 · 소라 · 내려가는 계단)
  'wave': '<path d="M3 9c2 0 2-2 4.5-2S10 9 12 9s2-2 4.5-2S19 9 21 9"/><path d="M3 15c2 0 2-2 4.5-2s2.5 2 4.5 2s2-2 4.5-2s2.500 2 4.500 2"/>',
  'bubble': '<circle cx="12" cy="12" r="7.5"/><path d="M9 10.5a3.200 3.200 0 0 1 3-3"/>',
  'pouch': '<path d="M9.500 4h5l-1 3.200c3.200 1.300 5 4.300 5 7.800a6.500 5.500 0 0 1-13 0c0-3.500 1.800-6.500 5-7.800z"/><path d="M10.200 7.200h3.600"/>',
  'shell': '<path d="M12 12a1 1 0 0 1 2 0a3 3 0 0 1-6 0a5 5 0 0 1 10 0a7 7 0 0 1-14 0a9 9 0 0 1 18 0"/>',
  'stairs-down': '<path d="M4 4h5v5h5v5h6"/><path d="M20 14v6"/>',
};

export const ICON_NAMES = Object.freeze(Object.keys(paths));

export const ICON_CATEGORIES = Object.freeze({
  navigation: ['arrow-left', 'arrow-right', 'arrow-back-up', 'arrow-up-right', 'arrows-horizontal', 'arrows-sort', 'chevron-down', 'chevron-up', 'chevron-left', 'chevron-right', 'caret-down-filled'],
  actions: ['x', 'plus', 'minus', 'check', 'menu', 'dots', 'dots-vertical', 'grip-vertical', 'resize-handle', 'maximize', 'search', 'filter', 'adjustments', 'settings', 'refresh', 'send-2', 'edit', 'trash', 'copy', 'upload', 'download', 'pin', 'link', 'lock', 'key', 'eye'],
  status: ['info-circle', 'alert-circle', 'alert-triangle', 'circle-check', 'circle-x', 'bell', 'bulb'],
  media: ['music', 'vol', 'mute', 'play', 'pause', 'next', 'prev', 'stop', 'repeat', 'queue'],
  editor: ['layout-dashboard', 'layout-inside', 'layout-outside', 'panel-left', 'panel-right', 'device-desktop', 'palette', 'typography', 'align-left', 'align-center', 'align-right', 'align-justified', 'blockquote', 'code', 'command', 'prompt', 'git-branch', 'photo-plus', 'list-details'],
  world: ['world', 'compass', 'map-pin', 'location-filled', 'calendar', 'clock', 'sun', 'moon', 'cloud', 'cloud-rain', 'cloud-snow', 'mist', 'wind', 'flame', 'leaf', 'wave', 'bubble', 'shell'],
  rpg: ['sword', 'shield', 'target', 'spark', 'bolt', 'crown', 'radar', 'diamond', 'ring', 'fuse', 'scale', 'coins', 'book', 'notebook', 'notes', 'file-description', 'receipt', 'bookmark', 'bookmarks', 'bookmark-minus', 'star', 'star-filled', 'heart', 'heart-filled', 'users', 'users-plus', 'chat', 'hand', 'gift', 'package', 'cup', 'home', 'room', 'stack', 'paw', 'zzz', 'ghost', 'brain', 'movie', 'pouch', 'stairs-down'],
});

export const sceneIcons = Object.freeze(
  Object.fromEntries(
    Object.entries(paths).map(([name, body]) => {
      if (solidSet.has(name)) {
        return [
          name,
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" stroke="none" focusable="false" aria-hidden="true">' + body + '</svg>',
        ];
      }
      return [
        name,
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true">' + body + '</svg>',
      ];
    })
  )
);
