'use strict';

const main = document.querySelector('#view');
let catalog = [];
let preferredVolume = 1;
let volumeMuted = false;
let disposePlayer = null;
let shuffleEnabled = false;
let repeatMode = 'off';
let sharedAudio = null;
let audioContext = null;
let gain = null;
let useGain = false;

function el(tag, attrs = {}, children = []) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'text') element.textContent = value;
    else if (key === 'class') element.className = value;
    else if (key === 'click') element.addEventListener('click', value);
    else element.setAttribute(key, value);
  }
  element.append(...children);
  return element;
}

function year(release) {
  return release.date ? new Date(release.date).getUTCFullYear() : '';
}

function duration(seconds) {
  if (!Number.isFinite(seconds)) return '';
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function releasePath(release) { return `#/releases/${release.id}`; }
function releaseMeta(release) { return [year(release), String(release.tracks.length)].filter(Boolean).join(' · '); }
function art(release, lazy = true) { return el('img', { class: 'art', src: release.art, alt: `Обложка «${release.title}»`, loading: lazy ? 'lazy' : 'eager', width: '600', height: '600' }); }
function panelHeading(title) { return el('div', { class: 'panel-heading' }, [el('h2', { text: title })]); }

function renderHome() {
  document.title = 'cenzorthesis';
  main.append(el('img', {
    class: 'home-artwork',
    src: 'assets/home-artwork-original-transparent.webp',
    alt: 'cenzorthesis — белые буквы',
    width: '2048',
    height: '2048'
  }));
}

function renderCatalog() {
  document.title = 'Релизы — cenzorthesis';
  main.append(el('div', { class: 'album-grid' }, catalog.map(release => el('a', { class: 'release-card', href: releasePath(release) }, [
    art(release),
    el('div', { class: 'caption' }, [el('span', { class: 'release-title', text: release.title }), el('span', { class: 'release-meta', text: releaseMeta(release) })])
  ]))));
}

function trackTitle(release, track) {
  const prefix = `${release.artist} - `;
  return track.title.startsWith(prefix) ? track.title.slice(prefix.length) : track.title;
}

// Keep the same media element (and its audio graph on iOS) on automatic
// release changes so the user's playback permission and volume are retained.
function getAudio() {
  if (sharedAudio) return sharedAudio;
  const audio = el('audio', { preload: 'metadata' });
  sharedAudio = audio;
  document.body.append(audio);
  useGain = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  try {
    audio.volume = 0.5;
    useGain ||= audio.volume !== 0.5;
    audio.volume = 1;
  } catch { useGain = true; }
  applyVolume();
  return audio;
}

function effectiveVolume() {
  return volumeMuted ? 0 : preferredVolume;
}

function applyVolume() {
  const level = effectiveVolume();
  // Native muting also works on iOS before the Web Audio graph is created.
  sharedAudio.muted = volumeMuted;
  if (gain) gain.gain.value = level;
  else if (!useGain) {
    try { sharedAudio.volume = level; } catch {}
  }
}

function prepareAudio() {
  if (useGain && !audioContext) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (Context) {
      try {
        audioContext = new Context();
        gain = audioContext.createGain();
        gain.gain.value = effectiveVolume();
        audioContext.createMediaElementSource(sharedAudio).connect(gain);
        gain.connect(audioContext.destination);
      } catch {
        audioContext?.close().catch(() => {});
        audioContext = null;
        gain = null;
        useGain = false;
        applyVolume();
      }
    } else {
      useGain = false;
      applyVolume();
    }
  }
  if (audioContext?.state !== 'running') audioContext?.resume().catch(() => {});
}

function shuffled(items) {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function adjacentRelease(release, direction) {
  const position = catalog.indexOf(release);
  return position >= 0 ? catalog[position + direction] : undefined;
}

function navigateRelease(release, direction, autoplay) {
  const target = adjacentRelease(release, direction);
  if (!target) return;
  history.pushState(null, '', releasePath(target));
  render({ autoplay, preserveAudio: true });
  window.scrollTo(0, 0);
}

function lineIcon(pathData, strokeWidth = '1.7') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', pathData);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', strokeWidth);
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.append(path);
  return svg;
}

const PLAY_PATH = 'M8 5L17 12 8 19';
const PAUSE_PATH = 'M8 5V19 M16 5V19';

function createShuffleIcon() {
  return lineIcon('M3 6h2.5c5.8 0 7.2 12 13 12H21M17 14l4 4-4 4M3 18h2.5c2.3 0 3.9-2 5.3-4.3M13.2 10.3C14.6 8 16.2 6 18.5 6H21M17 2l4 4-4 4');
}

function createRepeatIcon() {
  const icon = lineIcon('M17 2l4 4-4 4 M21 6H7a4 4 0 0 0-4 4v1 M7 22l-4-4 4-4 M3 18h14a4 4 0 0 0 4-4v-1');
  const one = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  one.setAttribute('class', 'repeat-one-mark');
  one.setAttribute('x', '12');
  one.setAttribute('y', '15');
  one.setAttribute('text-anchor', 'middle');
  one.setAttribute('fill', 'currentColor');
  one.setAttribute('font-size', '9');
  one.setAttribute('font-weight', '600');
  one.textContent = '1';
  icon.append(one);
  return icon;
}

function createLyricsIcon() {
  return lineIcon('M5 3.5h11.5L20 7v13.5H5Z M16.5 3.5V7H20 M8 10h8 M8 13.5h8 M8 17h5', '1.6');
}

function createPlayer(release) {
  const audio = getAudio();
  const events = new AbortController();
  const listen = (event, handler) => audio.addEventListener(event, handler, { signal: events.signal });
  let disposed = false;
  const playIcon = lineIcon(PLAY_PATH);
  const play = el('button', { type: 'button', class: 'player-control play-control', 'aria-label': 'Воспроизвести' }, [playIcon]);
  const previous = el('button', { type: 'button', class: 'player-control', 'aria-label': 'Предыдущий трек' }, [lineIcon('M11 5L3 12 11 19 M21 5L13 12 21 19')]);
  const next = el('button', { type: 'button', class: 'player-control', 'aria-label': 'Следующий трек' }, [lineIcon('M3 5L11 12 3 19 M13 5L21 12 13 19')]);
  const title = el('div', { class: 'now-playing' });
  const clock = el('span', { class: 'player-time', text: '0:00 / 0:00' });
  const seek = el('input', { class: 'player-seek', type: 'range', min: '0', max: '1', step: '0.1', value: '0', 'aria-label': 'Позиция воспроизведения' });
  const volume = el('input', { class: 'player-volume-slider', type: 'range', min: '0', max: '100', step: '1', 'aria-label': 'Громкость', id: 'player-volume' });
  const speakerPath = 'M4 9a4 4 0 0 1 0 6 M8 5a8.5 8.5 0 0 1 0 14 M12 2a12 12 0 0 1 0 20';
  const mutedPath = 'M4 9a4 4 0 0 1 0 6 M10 6L21 18 M21 6L10 18';
  const speakerSvg = lineIcon(speakerPath);
  const mute = el('button', { type: 'button', class: 'speaker-icon', 'aria-label': 'Выключить звук', 'aria-pressed': 'false', title: 'Выключить звук' }, [speakerSvg]);
  const status = el('p', { class: 'player-error', role: 'status' });
  const shuffle = el('button', { type: 'button', class: 'player-control shuffle-control', 'aria-label': 'Перемешать треки', 'aria-pressed': 'false', title: 'Перемешать треки' }, [createShuffleIcon()]);
  const repeat = el('button', { type: 'button', class: 'player-control repeat-control', 'aria-label': 'Повтор: выключен', 'aria-pressed': 'false', title: 'Повтор: выключен' }, [createRepeatIcon()]);
  const naturalOrder = release.tracks.map((_, i) => i);
  const canShuffle = naturalOrder.length > 1;
  shuffle.disabled = !canShuffle;
  let order = canShuffle && shuffleEnabled ? shuffled(naturalOrder) : naturalOrder.slice();
  let cursor = 0;
  let index = order[0];
  let hasStarted = false;
  let pendingSeek = null;
  let seekTimer = null;
  let seekFetch = null;
  let localAudioUrl = null;
  let selectedSource = null;

  function updateVolume() {
    volume.value = String(Math.round(effectiveVolume() * 100));
    volume.style.setProperty('--played', volume.value + '%');
    volume.setAttribute('aria-valuetext', volume.value + '%');
    speakerSvg.querySelector('path').setAttribute('d', volumeMuted ? mutedPath : speakerPath);
    mute.setAttribute('aria-pressed', String(volumeMuted));
    const label = volumeMuted ? 'Включить звук' : 'Выключить звук';
    mute.setAttribute('aria-label', label);
    mute.title = label;
    applyVolume();
  }

  function updateNavigation() {
    previous.disabled = cursor === 0 && !adjacentRelease(release, -1);
    previous.title = cursor === 0 ? 'Предыдущий релиз' : 'Предыдущий трек';
    next.disabled = cursor === order.length - 1 && repeatMode !== 'release' && !adjacentRelease(release, 1);
    const active = canShuffle && shuffleEnabled;
    shuffle.setAttribute('aria-pressed', String(active));
    shuffle.title = !canShuffle ? 'Один трек' : active ? 'Выключить перемешивание' : 'Перемешать треки';
    const repeatLabel = { off: 'Повтор: выключен', one: 'Повтор: один трек', release: 'Повтор: весь релиз' }[repeatMode];
    repeat.dataset.repeatMode = repeatMode;
    repeat.setAttribute('aria-label', repeatLabel);
    repeat.setAttribute('aria-pressed', String(repeatMode !== 'off'));
    repeat.title = repeatLabel;
  }

  mute.addEventListener('click', () => {
    volumeMuted = !volumeMuted;
    updateVolume();
  });
  volume.addEventListener('input', () => {
    const level = Number(volume.value) / 100;
    volumeMuted = level === 0;
    if (level > 0) preferredVolume = level;
    updateVolume();
  });
  updateVolume();

  function totalDuration() {
    return Number.isFinite(audio.duration) && audio.duration > 0
      ? audio.duration : release.tracks[index].duration;
  }

  function updateTime() {
    const total = totalDuration();
    // Media can report the old time while loading or seeking. Keep the requested
    // position on the timeline until the media element confirms the actual seek.
    const time = Math.max(0, Math.min(total || 0, pendingSeek?.target ?? audio.currentTime));
    seek.max = String(total || 1);
    seek.value = String(time);
    seek.style.setProperty('--played', `${total ? Math.min(100, time / total * 100) : 0}%`);
    clock.textContent = `${duration(time)} / ${duration(total)}`;
    seek.setAttribute('aria-valuetext', `${duration(time)} из ${duration(total)}`);
  }

  function clearSeek() {
    clearTimeout(seekTimer);
    seekTimer = null;
    seekFetch?.abort();
    seekFetch = null;
    pendingSeek = null;
  }

  function releaseLocalAudio() {
    if (localAudioUrl) URL.revokeObjectURL(localAudioUrl);
    localAudioUrl = null;
  }

  function seekFailed() {
    const resume = pendingSeek?.resumeAfterReload;
    clearSeek();
    status.textContent = 'Не удалось перемотать запись. Попробуй ещё раз.';
    updateTime();
    if (resume && audio.paused) startPlayback();
  }

  function confirmSeek() {
    if (!pendingSeek?.applied || audio.seeking || audio.readyState < 2 ||
        Math.abs(audio.currentTime - pendingSeek.target) > 0.65) return false;
    const resume = pendingSeek.resumeAfterReload;
    clearSeek();
    updateTime();
    if (resume && audio.paused) startPlayback();
    return true;
  }

  function watchSeek() {
    clearTimeout(seekTimer);
    seekTimer = setTimeout(() => {
      if (!pendingSeek || confirmSeek()) return;
      if (localAudioUrl) seekFailed();
      else loadSeekableCopy();
    }, 2400);
  }

  // Some static hosts or mobile browsers cannot seek to an unbuffered byte
  // range. Use a complete local copy only if native seeking does not work.
  // This leaves the shared media element and its volume/audio graph intact.
  async function loadSeekableCopy() {
    if (!pendingSeek || seekFetch || disposed) return;
    if (localAudioUrl) {
      seekFailed();
      return;
    }
    clearTimeout(seekTimer);
    const controller = new AbortController();
    seekFetch = controller;
    const source = selectedSource;
    try {
      const response = await fetch(source, { signal: controller.signal });
      if (!response.ok) throw new Error('Audio unavailable');
      const blob = await response.blob();
      if (disposed || seekFetch !== controller || !pendingSeek || source !== selectedSource) return;
      if (!blob.size) throw new Error('Empty audio');
      seekFetch = null;
      pendingSeek.resumeAfterReload = !audio.paused && !audio.ended;
      pendingSeek.applied = false;
      localAudioUrl = URL.createObjectURL(blob.type === 'audio/mpeg' ? blob : new Blob([blob], { type: 'audio/mpeg' }));
      audio.src = localAudioUrl;
      updateTime();
      watchSeek();
    } catch (error) {
      if (!disposed && seekFetch === controller && error.name !== 'AbortError') seekFailed();
    }
  }

  function applyPendingSeek() {
    if (!pendingSeek || pendingSeek.applied || seekFetch || disposed) return;
    if (audio.readyState < 1 || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
    pendingSeek.target = Math.max(0, Math.min(audio.duration, pendingSeek.target));
    pendingSeek.applied = true;
    try {
      audio.currentTime = pendingSeek.target;
      if (!confirmSeek()) watchSeek();
    } catch {
      if (localAudioUrl) seekFailed();
      else loadSeekableCopy();
    }
    updateTime();
  }

  function onTimeChange() {
    if (pendingSeek && !seekFetch) {
      if (!pendingSeek.applied) applyPendingSeek();
      else confirmSeek();
    }
    updateTime();
  }

  function updatePlayButton() {
    if (disposed) return;
    const playing = !audio.paused && !audio.ended;
    playIcon.querySelector('path').setAttribute('d', playing ? PAUSE_PATH : PLAY_PATH);
    play.setAttribute('aria-label', playing ? 'Пауза' : 'Воспроизвести');
    for (const [i, button] of Array.from(main.querySelectorAll('.track-title-button')).entries()) {
      const selected = i === index;
      const active = selected && playing;
      button.setAttribute('aria-label', `${active ? 'Пауза' : 'Воспроизвести'} трек: ${trackTitle(release, release.tracks[i])}`);
      if (selected) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
      button.closest('.track-row').dataset.selected = String(selected);
      button.closest('.track-row').dataset.playing = String(active);
    }
  }

  function startPlayback() {
    status.textContent = '';
    prepareAudio();
    audio.play().catch(error => {
      if (error.name !== 'AbortError' && !disposed) status.textContent = 'Не удалось воспроизвести запись. Нажми Play ещё раз.';
      updatePlayButton();
    });
  }

  function select(indexToPlay, autoplay = false, forceReload = false) {
    if (disposed || indexToPlay < 0 || indexToPlay >= release.tracks.length) return;
    index = indexToPlay;
    cursor = order.indexOf(index);
    const track = release.tracks[index];
    if (forceReload || selectedSource !== track.audio) {
      clearSeek();
      releaseLocalAudio();
      selectedSource = track.audio;
      audio.src = track.audio;
      status.textContent = '';
    }
    title.textContent = trackTitle(release, track);
    updateNavigation();
    updateTime();
    updatePlayButton();
    if (autoplay) startPlayback();
  }

  function restartTrack(autoplay) {
    clearSeek();
    audio.currentTime = 0;
    updateTime();
    if (autoplay) startPlayback();
  }

  function stepForward(autoplay, automatic = false) {
    if (disposed) return;
    if (automatic && repeatMode === 'one') {
      restartTrack(true);
      return;
    }
    if (cursor < order.length - 1) {
      select(order[cursor + 1], autoplay);
    } else if (repeatMode === 'release') {
      if (canShuffle && shuffleEnabled) {
        order = shuffled(naturalOrder);
        // Keep the first track in the new shuffle round different from
        // the one that has just finished.
        if (order[0] === index) [order[0], order[1]] = [order[1], order[0]];
      }
      if (order[0] === index) restartTrack(autoplay);
      else select(order[0], autoplay);
    } else {
      navigateRelease(release, 1, autoplay);
    }
  }

  function playTrack(i) {
    if (i !== index) {
      if (canShuffle && shuffleEnabled) {
        const passed = order.slice(0, cursor + 1).filter(n => n !== i);
        const remaining = order.slice(cursor + 1).filter(n => n !== i);
        order = [...passed, i, ...remaining];
      }
      select(i, true);
    } else if (audio.paused || audio.ended) {
      startPlayback();
    } else {
      audio.pause();
    }
  }

  shuffle.addEventListener('click', () => {
    if (!canShuffle) return;
    shuffleEnabled = !shuffleEnabled;
    if (shuffleEnabled && !hasStarted && audio.paused && audio.currentTime === 0) {
      // Before listening begins, the first track can also be chosen randomly.
      order = shuffled(naturalOrder);
      select(order[0]);
    } else if (shuffleEnabled) {
      // Preserve the current track and position while mixing the rest.
      order = [index, ...shuffled(naturalOrder.filter(n => n !== index))];
      cursor = 0;
    } else {
      order = naturalOrder.slice();
      cursor = order.indexOf(index);
    }
    updateNavigation();
  });

  repeat.addEventListener('click', () => {
    repeatMode = { off: 'one', one: 'release', release: 'off' }[repeatMode];
    updateNavigation();
  });
  play.addEventListener('click', () => {
    if (audio.paused || audio.ended) startPlayback();
    else audio.pause();
  });
  previous.addEventListener('click', () => {
    if (cursor > 0) select(order[cursor - 1], !audio.paused);
    else navigateRelease(release, -1, !audio.paused || audio.ended);
  });
  next.addEventListener('click', () => stepForward(!audio.paused));
  seek.addEventListener('input', () => {
    const target = Math.max(0, Math.min(totalDuration() || 0, Number(seek.value)));
    const resumeAfterReload = pendingSeek?.resumeAfterReload || false;
    pendingSeek = { target, applied: false, resumeAfterReload };
    status.textContent = '';
    updateTime();
    if (seekFetch) return;
    watchSeek();
    applyPendingSeek();
  });
  for (const event of ['timeupdate', 'loadedmetadata', 'durationchange', 'canplay', 'seeking', 'emptied']) listen(event, onTimeChange);
  listen('seeked', () => {
    if (pendingSeek?.applied && !seekFetch && !confirmSeek() && !audio.seeking &&
        Math.abs(audio.currentTime - pendingSeek.target) > 0.65) {
      if (localAudioUrl) seekFailed();
      else loadSeekableCopy();
    }
    updateTime();
  });
  for (const event of ['play', 'pause', 'ended']) listen(event, updatePlayButton);
  listen('play', () => { hasStarted = true; });
  listen('ended', () => stepForward(true, true));
  listen('error', () => { status.textContent = 'Запись недоступна.'; updatePlayButton(); });

  const panel = el('section', { class: 'panel player-panel', 'aria-label': 'Плеер' }, [
    el('div', { class: 'player-deck' }, [
      el('div', { class: 'player-titleline' }, [title, el('div', { class: 'player-modes' }, [shuffle, repeat])]),
      el('div', { class: 'player-controls' }, [previous, play, next, el('div', { class: 'player-timeline' }, [seek, clock])]),
      el('div', { class: 'player-volume' }, [mute, volume])
    ]),
    status
  ]);
  return { panel, start(autoplay) { select(order[0], autoplay, true); }, playTrack, dispose(preserveAudio = false) {
    disposed = true;
    events.abort();
    clearSeek();
    releaseLocalAudio();
    if (!preserveAudio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
  } };
}

function createCoverViewer(release) {
  const thumb = art(release, false);
  const dialog = el('dialog', { class: 'cover-dialog', 'aria-label': `Обложка «${release.title}» на весь экран` });
  const shade = el('div', { class: 'cover-shade', 'aria-hidden': 'true' });
  const image = el('img', { src: release.art, alt: `Обложка «${release.title}»`, width: '1200', height: '1200' });
  const closeButton = el('button', { type: 'button', class: 'cover-close', 'aria-label': 'Свернуть обложку' }, [image]);
  dialog.append(shade, closeButton);
  let expanded = false;
  let moving = null;
  let fading = null;

  function transformFrom(base, rect) {
    const dx = rect.left + rect.width / 2 - base.left - base.width / 2;
    const dy = rect.top + rect.height / 2 - base.top - base.height / 2;
    return `translate(${dx}px, ${dy}px) scale(${rect.width / base.width}, ${rect.height / base.height})`;
  }

  function setExpanded(open) {
    if (!dialog.open && !open) return;
    const justOpened = !dialog.open;
    if (justOpened) dialog.showModal();
    const startRect = justOpened ? thumb.getBoundingClientRect() : image.getBoundingClientRect();
    const startOpacity = Number(getComputedStyle(shade).opacity);
    moving?.cancel();
    fading?.cancel();
    expanded = open;
    closeButton.setAttribute('aria-label', open ? 'Свернуть обложку' : 'Снова увеличить обложку');
    const fullRect = image.getBoundingClientRect();
    const targetRect = open ? fullRect : thumb.getBoundingClientRect();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const options = { duration: reduced ? 0 : open ? 450 : 380, easing: 'cubic-bezier(.22,.75,.22,1)', fill: 'both' };
    moving = image.animate([{ transform: transformFrom(fullRect, startRect) }, { transform: transformFrom(fullRect, targetRect) }], options);
    fading = shade.animate([{ opacity: startOpacity }, { opacity: open ? 1 : 0 }], options);
    const currentMove = moving;
    currentMove.finished.then(() => {
      if (moving !== currentMove) return;
      shade.style.opacity = open ? '1' : '0';
      if (!open && dialog.open) dialog.close();
      moving.cancel();
      fading.cancel();
      moving = null;
      fading = null;
    }).catch(() => {});
  }

  const button = el('button', { type: 'button', class: 'cover-zoom', 'aria-haspopup': 'dialog', 'aria-label': `Увеличить обложку «${release.title}»`, click: () => setExpanded(true) }, [thumb]);
  closeButton.addEventListener('click', () => setExpanded(!expanded));
  dialog.addEventListener('cancel', event => { event.preventDefault(); setExpanded(false); });
  return { button, dialog };
}

function renderRelease(release, autoplay = false) {
  document.title = `${release.title} — cenzorthesis`;
  main.append(el('a', { class: 'player-control back release-back', href: '#/releases', 'aria-label': 'Назад к списку релизов', title: 'Назад к списку релизов' }, [lineIcon('M1 12H20 M1 12L7 6 M1 12L7 18')]));
  const cover = createCoverViewer(release);
  const info = el('div', { class: 'release-info' }, [cover.button, el('div', {}, [
    el('h2', { text: release.title }),
    el('p', { class: 'muted', text: release.artist }),
    el('p', { class: 'release-meta', text: releaseMeta(release) })
  ])]);
  const player = createPlayer(release);
  disposePlayer = player.dispose;
  const tracks = el('ol', { class: 'tracks' }, release.tracks.map((track, i) => {
    const title = trackTitle(release, track);
    const lyrics = el('div', { class: 'track-lyrics', id: `track-lyrics-${i}`, hidden: '', text: track.lyrics || 'Текст пока не добавлен.' });
    if (!track.lyrics) lyrics.classList.add('muted');
    const titleButton = el('button', { type: 'button', class: 'track-title-button', 'aria-label': `Воспроизвести трек: ${title}`, click: () => player.playTrack(i) }, [
      el('span', { class: 'track-name', text: title })
    ]);
    const lyricsButton = el('button', { type: 'button', class: 'track-lyrics-button', 'aria-expanded': 'false', 'aria-controls': lyrics.id, 'aria-label': `Открыть текст трека: ${title}`, title: 'Текст трека' }, [createLyricsIcon()]);
    lyricsButton.addEventListener('click', () => {
      lyrics.hidden = !lyrics.hidden;
      lyricsButton.setAttribute('aria-expanded', String(!lyrics.hidden));
      lyricsButton.setAttribute('aria-label', `${lyrics.hidden ? 'Открыть' : 'Свернуть'} текст трека: ${title}`);
    });
    return el('li', {}, [
      el('div', { class: 'track-row' }, [
        titleButton,
        el('span', { class: 'duration', text: duration(track.duration) }),
        lyricsButton
      ]), lyrics
    ]);
  }));
  const trackPanel = el('details', { class: 'panel tracklist-accordion release-accordion' }, [
    el('summary', { class: 'panel-heading release-summary' }, [
      el('span', { class: 'release-summary-title', text: 'Треклист' }),
      el('span', { class: 'lyrics-caret', 'aria-hidden': 'true', text: '▸' })
    ]), tracks
  ]);
  main.append(el('div', { class: 'release-detail' }, [info, el('div', { class: 'track-section' }, [player.panel, trackPanel])]), cover.dialog);
  player.start(autoplay);
}

function renderLyrics() {
  document.title = 'Тексты — cenzorthesis';
  const groups = catalog.filter(release => release.tracks.some(track => track.lyrics));
  main.append(el('div', { class: 'lyrics-catalog' }, groups.map(release => {
    const summary = el('summary', { class: 'panel-heading release-summary' }, [
      el('span', { class: 'release-summary-title', text: release.title }),
      el('span', { class: 'lyrics-caret', 'aria-hidden': 'true', text: '▸' })
    ]);
    const content = release.tracks.length === 1
      ? [el('div', { class: 'track-lyrics', text: release.tracks[0].lyrics })]
      : release.tracks.filter(track => track.lyrics).map(track => el('details', { class: 'lyric-entry' }, [
        el('summary', {}, [el('span', { class: 'track-name', text: trackTitle(release, track) }), el('span', { class: 'lyrics-caret', 'aria-hidden': 'true', text: '▸' })]),
        el('div', { class: 'track-lyrics', text: track.lyrics })
      ]));
    return el('details', { class: 'panel lyric-release release-accordion' }, [summary, ...content]);
  })));
}

function renderPlaceholder(name) {
  document.title = `${name} — cenzorthesis`;
  main.append(el('div', { class: 'placeholder' }, [
    el('p', { class: 'muted', text: 'раздел в разработке' }),
    el('a', { class: 'placeholder-home', href: '#/', text: 'на главную' })
  ]));
}

function render({ autoplay = false, preserveAudio = false } = {}) {
  const [route, id] = location.hash.replace(/^#\/?/, '').split('/');
  const activeSection = ['releases', 'lyrics', 'video', 'artifacts'].includes(route) ? route : 'home';
  const release = route === 'releases' ? catalog.find(entry => entry.id === id) : null;
  main.dataset.page = release ? 'release' : activeSection;
  document.body.classList.toggle('home-page', main.dataset.page === 'home');
  document.querySelector('.hero').dataset.page = main.dataset.page;
  document.querySelector('.home-link').hidden = activeSection === 'home';
  document.querySelectorAll('[data-nav]').forEach(link => {
    if (link.dataset.nav === activeSection) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  disposePlayer?.(preserveAudio);
  disposePlayer = null;
  main.replaceChildren();
  if (route === 'releases') {
    if (release) renderRelease(release, autoplay); else renderCatalog();
  } else if (route === 'lyrics') renderLyrics();
  else if (route === 'video') renderPlaceholder('Видео');
  else if (route === 'artifacts') renderPlaceholder('Артефакты');
  else renderHome();
}

async function start() {
  try {
    const response = await fetch('catalog.json');
    if (!response.ok) throw new Error('Catalog unavailable');
    catalog = await response.json();
    render();
    addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); main.focus({ preventScroll: true }); });
  } catch {
    main.replaceChildren(el('p', { text: 'Не удалось загрузить каталог. Обнови страницу.' }));
  }
}
start();
